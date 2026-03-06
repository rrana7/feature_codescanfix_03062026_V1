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

// Max number of records per node
const EXEC_MAX_RECORDS = process.env.EXEC_MAX_RECORDS 
    ? parseInt(process.env.EXEC_MAX_RECORDS) 
    : null;

/**
 * Starts a PySpark service asynchronously for processing data flow nodes.
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {Array} nodes - Array of nodes to process.
 * @returns {Object} - Object containing success status, batchId and error message if failed.
 */
async function startPySparkJob(projectName, projectVersion, dataFlowName, nodes) {
    try {
        console.log(`[Spark-Lambda] Starting PySpark job for ${nodes.length} nodes`);
        
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !Array.isArray(nodes)) {
            return {
                success: false,
                error: 'Missing or invalid required parameters'
            };
        }

        // Transform nodes for spark execution and upload local files to S3
        const transformedNodes = await Promise.all(nodes.map(async (node) => {
            const transformedNode = { ...node };
            
            // Handle input-file nodes with local files
            if (node.nodeType === 'input-file' && (!node.fileSource || node.fileSource === 'local')) {
                try {
                    // For local files, the filename is stored in filePath property
                    const fullFilePath = node.filePath;
                    if (fullFilePath) {
                        // Extract just the filename for S3 key construction
                        const fileName = fullFilePath.split('/').pop();
                        console.log(`[Spark-Lambda] Uploading local file ${fullFilePath} for node ${node.nodeId}`);
                        
                        // Read file from local store using full path
                        const fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, node.nodeId, fullFilePath);
                        
                        // Upload to cloud storage in spark execution path
                        let uploadPath;
                        if (storageProvider === 'AZURE') {
                            const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;
                            const prefix = process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA || '';
                            const fileKey = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}/${fileName}`;
                            await fileStore.createFileFromBuffer(containerName, fileKey, fileBuffer);
                            const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
                            uploadPath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${fileKey}`;
                            transformedNode.fileSource = 'adls';
                        } else {
                            const bucketName = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
                            const s3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}/${fileName}`;
                            await fileStore.createFileFromBuffer(bucketName, s3Key, fileBuffer);
                            uploadPath = `s3://${bucketName}/${s3Key}`;
                            transformedNode.fileSource = 's3';
                        }
                        
                        // Update node to use cloud storage path
                        transformedNode.filePath = uploadPath;
                        
                        console.log(`[Spark-Lambda] Successfully uploaded file to ${transformedNode.filePath}`);
                    }
                } catch (uploadError) {
                    console.error(`Failed to upload file for node ${node.nodeId}:`, uploadError);
                    // Continue with original node if upload fails
                }
            }
            
            // Handle output-file nodes
            else if (node.nodeType === 'output-file') {
                // Check if user has configured S3 settings
                if (node.fileTarget === 's3') {
                    // Use user-configured S3 path
                    let s3Path = `${node.filePath || ''}`.replace(/\/+$/, ''); // Remove trailing slashes
                    
                    // Add filename without extension if provided
                    if (node.fileName) {
                        const fileNameWithoutExt = node.fileName.split('.')[0];
                        s3Path = s3Path ? `${s3Path}/${fileNameWithoutExt}` : fileNameWithoutExt;
                    }
                    
                    transformedNode.filePath = s3Path;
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


        // Generate batchId
        const batchId = Date.now();

                // Upload nodes as JSON file to S3
        const nodesJson = JSON.stringify(transformedNodes, null, 2);
        const nodesS3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${batchId}/nodes.json`;
        
        await fileStore.createFileFromBuffer(
            process.env.EXEC_PYSPARK_S3_BUCKET_NAME,
            nodesS3Key,
            Buffer.from(nodesJson, 'utf-8')
        );

        const nodesS3Path = `s3://${process.env.EXEC_PYSPARK_S3_BUCKET_NAME}/${nodesS3Key}`;


        // Construct the Lambda payload
        const payload = {
            batchID: batchId,
            s3Path: sqlExecS3Path,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            outputRowLimit: EXEC_MAX_RECORDS,
            payload: nodesS3Path
        };

        // Invoke Lambda function asynchronously
        const command = new InvokeCommand({
            FunctionName: process.env.EXEC_PYSPARK_LAMBDA_START_NAME,
            InvocationType: 'Event', // Changed to Event for async invocation
            Payload: Buffer.from(JSON.stringify(payload))
        });

        // Send the command but don't wait for response
        await lambdaClient.send(command);
        
        // Return immediately with batchId
        return {
            success: true,
            batchId: batchId,
            message: 'PySpark job started successfully',
            jobId: ''
        };

    } catch (error) {
        console.error('PySpark Service Error:', error);
        return {
            success: false,
            error: error.message || 'Unknown error occurred while starting PySpark service'
        };
    }
}

/**
 * Starts a PySpark service for processing data flow nodes.
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {Array} nodes - Array of nodes to process.
 * @returns {Object} - Object containing success status, jobId, batchId and error message if failed.
 */
async function startPySparkJobSync(projectName, projectVersion, dataFlowName, nodes) {
    try {
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !Array.isArray(nodes)) {
            return {
                success: false,
                error: 'Missing or invalid required parameters'
            };
        }

        // Transform nodes for spark execution and upload local files to S3
        const transformedNodes = await Promise.all(nodes.map(async (node) => {
            const transformedNode = { ...node };
            
            // Handle input-file nodes with local files
            if (node.nodeType === 'input-file' && (!node.fileSource || node.fileSource === 'local')) {
                try {
                    // For local files, the filename is stored in filePath property
                    const fullFilePath = node.filePath;
                    if (fullFilePath) {
                        // Extract just the filename for S3 key construction
                        const fileName = fullFilePath.split('/').pop();
                        console.log(`[Spark-Lambda-Sync] Uploading local file ${fullFilePath} for node ${node.nodeId}`);
                        
                        // Read file from local store using full path
                        const fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, node.nodeId, fullFilePath);
                        
                        // Upload to cloud storage in spark execution path
                        let uploadPath;
                        if (storageProvider === 'AZURE') {
                            const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;
                            const prefix = process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA || '';
                            const fileKey = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}/${fileName}`;
                            await fileStore.createFileFromBuffer(containerName, fileKey, fileBuffer);
                            const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
                            uploadPath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${fileKey}`;
                            transformedNode.fileSource = 'adls';
                        } else {
                            const bucketName = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
                            const s3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}/${fileName}`;
                            await fileStore.createFileFromBuffer(bucketName, s3Key, fileBuffer);
                            uploadPath = `s3://${bucketName}/${s3Key}`;
                            transformedNode.fileSource = 's3';
                        }
                        
                        // Update node to use cloud storage path
                        transformedNode.filePath = uploadPath;
                        
                        console.log(`[Spark-Lambda-Sync] Successfully uploaded file to ${transformedNode.filePath}`);
                    }
                } catch (uploadError) {
                    console.error(`Failed to upload file for node ${node.nodeId}:`, uploadError);
                    // Continue with original node if upload fails
                }
            }
            
            // Handle output-file nodes
            else if (node.nodeType === 'output-file') {
                // Check if user has configured S3 settings
                if (node.fileTarget === 's3') {
                    // Use user-configured S3 path
                    let s3Path = `${node.filePath || ''}`.replace(/\/+$/, ''); // Remove trailing slashes
                    
                    // Add filename without extension if provided
                    if (node.fileName) {
                        const fileNameWithoutExt = node.fileName.split('.')[0];
                        s3Path = s3Path ? `${s3Path}/${fileNameWithoutExt}` : fileNameWithoutExt;
                    }
                    
                    transformedNode.filePath = s3Path;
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

        // Generate batchId
        const batchId = Date.now();

        // Upload nodes as JSON file to S3
        const nodesJson = JSON.stringify(transformedNodes, null, 2);
        const nodesS3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${batchId}/nodes.json`;
        
        await fileStore.createFileFromBuffer(
            process.env.EXEC_PYSPARK_S3_BUCKET_NAME,
            nodesS3Key,
            Buffer.from(nodesJson, 'utf-8')
        );

        const nodesS3Path = `s3://${process.env.EXEC_PYSPARK_S3_BUCKET_NAME}/${nodesS3Key}`;

        // Construct the Lambda payload
        const payload = {
            batchID: batchId,
            s3Path: sqlExecS3Path,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            outputRowLimit: EXEC_MAX_RECORDS,
            payload: nodesS3Path
        };

        // Invoke Lambda function
        const command = new InvokeCommand({
            FunctionName: process.env.EXEC_PYSPARK_LAMBDA_START_NAME,
            InvocationType: 'RequestResponse',
            Payload: Buffer.from(JSON.stringify(payload))
        });

        const response = await lambdaClient.send(command);
        const responseData = JSON.parse(Buffer.from(response.Payload).toString());
        
        // Check if the request was successful
        if (response.StatusCode === 200 && responseData?.body) {
            const responseBody = JSON.parse(responseData.body);
            return {
                success: true,
                jobId: '',
                batchId: batchId,
                nodes: responseBody.nodes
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
 * @returns {Object} - Object containing job status information.
 */
async function checkPySparkJobStatus(projectName, projectVersion, dataFlowName, batchId) {
    try {
        // Construct the Lambda payload
        const payload = {
            execType: 'lambda',
            batchID: batchId,
            s3Path: sqlExecS3Path,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName)
        };

        // Invoke Lambda function with API Gateway path parameter format
        const command = new InvokeCommand({
            FunctionName: process.env.EXEC_PYSPARK_LAMBDA_STATUS_NAME,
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
            status: 'FAILED',
            error: error.message || 'Error occurred while checking job status'
        };
    }
}

module.exports = {
    startPySparkJob,
    startPySparkJobSync,
    checkPySparkJobStatus
};
