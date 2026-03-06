// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const { LambdaClient, InvokeCommand } = require('@aws-sdk/client-lambda');

// Import cloud platform file store interface (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const fileStore = require('./CloudPlatform_Interface_FileStore.js');

// Initialize AWS Lambda client
const lambdaClient = new LambdaClient({ 
    region: process.env.REGION 
});

// Determine storage provider
const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

// Base path for PySpark execution engine (supports both S3 and ADLS)
let sqlExecS3Path;
if (storageProvider === 'AZURE') {
    // Azure ADLS ABFSS format
    const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME || '';
    const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME || '';
    const prefix = process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA || '';
    sqlExecS3Path = accountName && containerName 
        ? `abfss://${containerName}@${accountName}.dfs.core.windows.net/${prefix}`
        : '';
} else {
    // AWS S3 format
    const bucketName = process.env.EXEC_PYSPARK_S3_BUCKET_NAME || '';
    const prefix = process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA || '';
    sqlExecS3Path = bucketName 
        ? `s3://${bucketName}/${prefix}`
        : '';
}

/**
 * Starts a PySpark service for processing data flow nodes.
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {Array} nodes - Array of nodes to process.
 * @param {Object} envVars - Data flow environment variables.
 * @returns {Object} - Object containing success status, jobId, batchId and error message if failed.
 */
async function startPySparkJob(projectName, projectVersion, dataFlowName, nodes, envVars = {}) {
    try {
        console.log(`[Spark-Glue] Starting PySpark job for ${nodes.length} nodes`);
        
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !Array.isArray(nodes)) {
            return {
                success: false,
                error: 'Missing or invalid required parameters'
            };
        }

        // Generate batchId early to use for S3 key construction
        const batchId = Date.now();

        // Transform nodes for spark execution and upload local files to S3
        const transformedNodes = await Promise.all(nodes.map(async (node) => {
            const transformedNode = { ...node };
            
            // Handle input-file nodes with local files
            if (node.nodeType === 'input-file' && (!node.fileSource || node.fileSource === 'local')) {
                console.log(`[Spark-Glue] Processing input-file node ${node.nodeId} for Spark execution`);
                console.log(`[Spark-Glue] Node executionEngine: ${node.executionEngine}`);
                
                try {
                    // For input-file nodes that are part of the Spark job, we need to:
                    // 1. Read the local file from the browser upload location
                    // 2. Upload it to the expected cloud storage location for Spark
                    const fileName = node.filePath.split('/').pop();
                    
                    let storageKey, uploadPath;
                    if (storageProvider === 'AZURE') {
                        const prefix = process.env.EXEC_PYSPARK_ADLS_PREFIX_INPUT_DATA || process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA || '';
                        storageKey = `${prefix}/${projectName}/${projectVersion}/local data/${dataFlowName}/${batchId}/${node.nodeId}/${fileName}`;
                        const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
                        const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;
                        uploadPath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${storageKey}`;
                        console.log(`[Spark-Glue] Will upload file to ADLS: ${uploadPath}`);
                    } else {
                        storageKey = `${process.env.EXEC_PYSPARK_S3_PREFIX_INPUT_DATA || process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/local data/${dataFlowName}/${batchId}/${node.nodeId}/${fileName}`;
                        const bucketName = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
                        uploadPath = `s3://${bucketName}/${storageKey}`;
                        console.log(`[Spark-Glue] Will upload file to S3: ${uploadPath}`);
                    }
                    
                    // Try to read the file from the temporary upload location first
                    let fileBuffer = null;
                    try {
                        // Check if file exists in filestore (from previous upload)
                        fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, node.nodeId, node.filePath);
                        console.log(`[Spark-Glue] Found file in filestore for node ${node.nodeId}`);
                    } catch (fileStoreError) {
                        console.log(`[Spark-Glue] File not in filestore for node ${node.nodeId}: ${fileStoreError.message}`);
                        
                        // If not in filestore, this might be a fresh upload - check temp upload location
                        // This would require access to the actual uploaded file buffer
                        // For now, we'll need to handle this case differently
                        throw new Error(`File ${node.filePath} not found in filestore. Input files must be uploaded before Spark execution.`);
                    }
                    
                    if (fileBuffer) {
                        // Upload to cloud storage in spark execution path
                        const containerOrBucket = storageProvider === 'AZURE' 
                            ? process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME 
                            : process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
                        await fileStore.createFileFromBuffer(containerOrBucket, storageKey, fileBuffer);
                        console.log(`[Spark-Glue] Successfully uploaded file to cloud storage`);
                        
                        // Update node to use cloud storage path
                        transformedNode.filePath = uploadPath;
                        transformedNode.fileSource = storageProvider === 'AZURE' ? 'adls' : 's3';
                        
                        console.log(`[Spark-Glue] Converted input-file node to cloud storage path: ${transformedNode.filePath}`);
                    }
                } catch (uploadError) {
                    console.error(`[Spark-Glue] Failed to upload file for node ${node.nodeId}:`, uploadError);
                    // Keep original node properties if upload fails
                }
            }
            
            // Handle output-file nodes
            else if (node.nodeType === 'output-file') {
                // Check if user has configured cloud storage settings
                if (node.fileTarget === 's3' || node.fileTarget === 'adls') {
                    // Use user-configured cloud storage path
                    let storagePath = `${node.filePath || ''}`.replace(/\/+$/, ''); // Remove trailing slashes
                    
                    // Add filename without extension if provided
                    if (node.fileName) {
                        const fileNameWithoutExt = node.fileName.split('.')[0];
                        storagePath = storagePath ? `${storagePath}/${fileNameWithoutExt}` : fileNameWithoutExt;
                    }
                    
                    transformedNode.filePath = storagePath;
                } else {
                    // Set default cloud storage output path for spark when no user config
                    if (storageProvider === 'AZURE') {
                        const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
                        const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;
                        const prefix = process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA || '';
                        let fileKey = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}`;
                        
                        // Add filename without extension if provided
                        if (node.fileName) {
                            const fileNameWithoutExt = node.fileName.split('.')[0];
                            fileKey = `${fileKey}/${fileNameWithoutExt}`;
                        }
                        transformedNode.filePath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${fileKey}`;
                    } else {
                        const bucketName = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
                        let s3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}`;
                        
                        // Add filename without extension if provided
                        if (node.fileName) {
                            const fileNameWithoutExt = node.fileName.split('.')[0];
                            s3Key = `${s3Key}/${fileNameWithoutExt}`;
                        }
                        transformedNode.filePath = `s3://${bucketName}/${s3Key}`;
                    }
                }
            }
            
            return transformedNode;
        }));

        // Upload nodes as JSON file to S3
        const nodesJson = JSON.stringify(transformedNodes, null, 2);
        const nodesS3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${batchId}/nodes.json`;
        
        await fileStore.createFileFromBuffer(
            process.env.EXEC_PYSPARK_S3_BUCKET_NAME,
            nodesS3Key,
            Buffer.from(nodesJson, 'utf-8')
        );

        const nodesS3Path = `s3://${process.env.EXEC_PYSPARK_S3_BUCKET_NAME}/${nodesS3Key}`;

        // Collect and upload data flow environment variables as JSON file to S3
        const environmentVars = envVars || {};
        
        const environmentJson = JSON.stringify(environmentVars, null, 2);
        const environmentS3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${batchId}/envVars.json`;
        
        await fileStore.createFileFromBuffer(
            process.env.EXEC_PYSPARK_S3_BUCKET_NAME,
            environmentS3Key,
            Buffer.from(environmentJson, 'utf-8')
        );

        const environmentS3Path = `s3://${process.env.EXEC_PYSPARK_S3_BUCKET_NAME}/${environmentS3Key}`;

        // Construct the Lambda payload
        const payload = {
            batchID: batchId,
            s3Path: sqlExecS3Path,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            payload: nodesS3Path,
            environmentVariablePath: environmentS3Path
        };

        // Invoke Lambda function
        const command = new InvokeCommand({
            FunctionName: process.env.EXEC_PYSPARK_GLUE_START_NAME,
            InvocationType: 'RequestResponse',
            Payload: Buffer.from(JSON.stringify(payload))
        });

        const response = await lambdaClient.send(command);
        const responseData = JSON.parse(Buffer.from(response.Payload).toString());
        
        // Check if the request was successful
        if (response.StatusCode === 200 && responseData?.jobRunId) {
            return {
                success: true,
                jobId: responseData.jobRunId,
                batchId: batchId
            };
        } else {
            return {
                success: false,
                error: responseData?.error || 'PySpark service started but did not return a valid response'
            };
        }

    } catch (error) {
        console.error('PySpark Service Error:', error);
        return {
            success: false,
            error: error.message || 'Unknown error occurred while starting PySpark service'
        };
    }
}

/**
 * Checks the status of a PySpark job.
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {string} jobRunId - ID of the job run to check.
 * @returns {Object} - Object containing job status information.
 */
async function checkPySparkJobStatus(projectName, projectVersion, dataFlowName, batchId, jobRunId) {
    try {
        if (!jobRunId) {
            return {
                success: false,
                error: 'Missing job run ID'
            };
        }

        // Construct the Lambda payload
        const payload = {
            execType: 'glue',
            batchID: batchId,
            s3Path: sqlExecS3Path,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            jobRunId
        };

        // Invoke Lambda function with API Gateway path parameter format
        const command = new InvokeCommand({
            FunctionName: process.env.EXEC_PYSPARK_GLUE_STATUS_NAME,
            InvocationType: 'RequestResponse',
            Payload: Buffer.from(JSON.stringify(payload))
        });

        const response = await lambdaClient.send(command);
        const responseData = JSON.parse(Buffer.from(response.Payload).toString());
        const status = responseData.status.toUpperCase();

        // Recursive helper function to standardize node structure
        const standardizeNode = (node) => {
            const standardizedNode = {
                id: node.nodeId,
                type: node.nodeType,
                name: node.name || node.dataframe,
                childNodes: []
            };

            // Recursively standardize child nodes if they exist
            if (Array.isArray(node.childNodes) && node.childNodes.length > 0) {
                standardizedNode.childNodes = node.childNodes.map(childNode => standardizeNode(childNode));
            }

            return standardizedNode;
        }

        // Compile executed nodes
        const executedNodes = (responseData.nodes || []).map((x) => standardizeNode(x));

        // Map status to success/failure
        if (['COMPLETED', 'SUCCEEDED'].includes(status)) {
            return {
                success: true,
                status: 'SUCCEEDED',
                executedNodes,
                inProgress: false
            };
        } else if (['ERROR', 'FAILED', 'TIMEOUT', 'STOPPED'].includes(status)) {
            return {
                success: false,
                status: 'FAILED',
                executedNodes,
                error: `Job failed with status: ${status}`,
                inProgress: false
            };
        } else {
            // For statuses like 'RUNNING', 'PENDING', etc.
            return {
                success: true,
                status: 'IN PROGRESS',
                executedNodes,
                inProgress: true
            };
        }

    } catch (error) {
        console.error('Error checking job status:', error);
        return {
            success: false,
            error: error.message || 'Error occurred while checking job status'
        };
    }
}

module.exports = {
    startPySparkJob,
    checkPySparkJobStatus
};