// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const axios = require('axios');
const { DefaultAzureCredential, ClientSecretCredential } = require('@azure/identity');

// Import ADLS file store interface (Fabric uses Azure storage only)
const fileStore = require('./CloudPlatform_Interface_FileStore.js');

// Fabric storage configuration (ADLS/OneLake only - no S3)
const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME || '';
const containerName = process.env.EXEC_FABRIC_CONTAINER_NAME || process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME || '';
const prefix = process.env.EXEC_FABRIC_PREFIX_OP_DATA || process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA || '';

const fabricStoragePath = accountName && containerName 
    ? `abfss://${containerName}@${accountName}.dfs.core.windows.net/${prefix}`
    : '';

// Fabric workspace configuration
const FABRIC_WORKSPACE_ID = process.env.FABRIC_WORKSPACE_ID || '';
const FABRIC_NOTEBOOK_ID = process.env.FABRIC_NOTEBOOK_ID || '';
const AZURE_TENANT_ID = process.env.AZURE_TENANT_ID || '';
const AZURE_CLIENT_ID = process.env.AZURE_CLIENT_ID || '';
const AZURE_CLIENT_SECRET = process.env.AZURE_CLIENT_SECRET || '';
const FABRIC_TRIGGER_FUNCTION_URL = process.env.FABRIC_TRIGGER_FUNCTION_URL || '';

// Max number of records per node
const EXEC_MAX_RECORDS = process.env.EXEC_MAX_RECORDS 
    ? parseInt(process.env.EXEC_MAX_RECORDS) 
    : null;

/**
 * Get Azure access token for Fabric API
 * @returns {Promise<string>} Access token
 */
async function getAzureAccessToken() {
    try {
        let credential;
        
        if (AZURE_CLIENT_ID && AZURE_CLIENT_SECRET && AZURE_TENANT_ID) {
            // Service principal authentication
            credential = new ClientSecretCredential(
                AZURE_TENANT_ID,
                AZURE_CLIENT_ID,
                AZURE_CLIENT_SECRET
            );
        } else {
            // Managed identity or default credentials
            credential = new DefaultAzureCredential();
        }
        
        const tokenResponse = await credential.getToken('https://api.fabric.microsoft.com/.default');
        return tokenResponse.token;
        
    } catch (error) {
        console.error('[Fabric] Error getting access token:', error);
        throw new Error(`Failed to get Azure access token: ${error.message}`);
    }
}

/**
 * Starts a Fabric Spark notebook job for processing data flow nodes.
 * Equivalent to AWS Glue startPySparkJob function.
 * 
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {Array} nodes - Array of nodes to process.
 * @param {Object} envVars - Data flow environment variables.
 * @returns {Object} - Object containing success status, jobId, batchId and error message if failed.
 */
async function startFabricSparkJob(projectName, projectVersion, dataFlowName, nodes, envVars = {}) {
    try {
        console.log(`[Fabric-Spark] Starting Fabric notebook for ${nodes.length} nodes`);
        
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !Array.isArray(nodes)) {
            return {
                success: false,
                error: 'Missing or invalid required parameters'
            };
        }
        
        if (!FABRIC_WORKSPACE_ID || !FABRIC_NOTEBOOK_ID) {
            return {
                success: false,
                error: 'Missing Fabric workspace or notebook configuration. Set FABRIC_WORKSPACE_ID and FABRIC_NOTEBOOK_ID environment variables.'
            };
        }
        
        // Generate batchId
        const batchId = Date.now();
        
        // Transform nodes for Fabric execution (same logic as Glue)
        const transformedNodes = await Promise.all(nodes.map(async (node) => {
            const transformedNode = { ...node };
            
            // Handle input-file nodes with local files
            if (node.nodeType === 'input-file' && (!node.fileSource || node.fileSource === 'local')) {
                console.log(`[Fabric-Spark] Processing input-file node ${node.nodeId}`);
                
                try {
                    const fileName = node.filePath.split('/').pop();
                    
                    // Construct ADLS path (Fabric uses ADLS/OneLake only)
                    const inputPrefix = process.env.EXEC_FABRIC_PREFIX_INPUT_DATA || process.env.EXEC_FABRIC_PREFIX_OP_DATA || '';
                    const storageKey = `${inputPrefix}/${projectName}/${projectVersion}/local data/${dataFlowName}/${batchId}/${node.nodeId}/${fileName}`;
                    const uploadPath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${storageKey}`;
                    
                    console.log(`[Fabric-Spark] Uploading file to ADLS: ${uploadPath}`);
                    
                    // Read file from filestore
                    const fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, node.nodeId, node.filePath);
                    console.log(`[Fabric-Spark] Found file in filestore for node ${node.nodeId}`);
                    
                    // Upload to ADLS
                    await fileStore.createFileFromBuffer(containerName, storageKey, fileBuffer);
                    console.log(`[Fabric-Spark] Successfully uploaded file to ADLS`);
                    
                    // Update node
                    transformedNode.filePath = uploadPath;
                    transformedNode.fileSource = 'adls';
                    
                } catch (uploadError) {
                    console.error(`[Fabric-Spark] Failed to upload file for node ${node.nodeId}:`, uploadError);
                }
            }
            
            // Handle output-file nodes
            else if (node.nodeType === 'output-file') {
                // Check if user has configured ADLS storage settings
                if (node.fileTarget === 'adls') {
                    // Use user-configured ADLS path
                    let storagePath = `${node.filePath || ''}`.replace(/\/+$/, '');
                    
                    // Add filename without extension if provided
                    if (node.fileName) {
                        const fileNameWithoutExt = node.fileName.split('.')[0];
                        storagePath = storagePath ? `${storagePath}/${fileNameWithoutExt}` : fileNameWithoutExt;
                    }
                    
                    transformedNode.filePath = storagePath;
                } else {
                    // Default ADLS path (Fabric uses ADLS/OneLake only)
                    let fileKey = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${node.nodeId}`;
                    
                    // Add filename without extension if provided
                    if (node.fileName) {
                        const fileNameWithoutExt = node.fileName.split('.')[0];
                        fileKey = `${fileKey}/${fileNameWithoutExt}`;
                    }
                    
                    transformedNode.filePath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${fileKey}`;
                }
            }
            
            return transformedNode;
        }));
        
        // Upload nodes and environment variables to ADLS
        const nodesJson = JSON.stringify(transformedNodes, null, 2);
        const environmentJson = JSON.stringify(envVars, null, 2);
        
        const nodesKey = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${batchId}/nodes.json`;
        const envVarsKey = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${batchId}/envVars.json`;
        
        await fileStore.createFileFromBuffer(containerName, nodesKey, Buffer.from(nodesJson, 'utf-8'));
        await fileStore.createFileFromBuffer(containerName, envVarsKey, Buffer.from(environmentJson, 'utf-8'));
        
        // Construct ADLS paths
        const nodesPath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${nodesKey}`;
        const envVarsPath = `abfss://${containerName}@${accountName}.dfs.core.windows.net/${envVarsKey}`;
        
        // Construct the Fabric trigger payload
        const payload = {
            batchID: batchId,
            storagePath: fabricStoragePath,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            payload: nodesPath,
            environmentVariablePath: envVarsPath
        };
        
        // Call Fabric trigger Azure Function
        const response = await axios.post(FABRIC_TRIGGER_FUNCTION_URL, payload, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (response.status === 200 && response.data?.jobRunId) {
            return {
                success: true,
                jobId: response.data.jobRunId,
                batchId: batchId
            };
        } else {
            return {
                success: false,
                error: response.data?.error || 'Fabric notebook started but did not return a valid response'
            };
        }
        
    } catch (error) {
        console.error('[Fabric-Spark] Error:', error);
        return {
            success: false,
            error: error.message || 'Unknown error occurred while starting Fabric Spark job'
        };
    }
}

/**
 * Checks the status of a Fabric Spark notebook job.
 * Equivalent to AWS Glue checkPySparkJobStatus function.
 * 
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {string} batchId - Batch ID of the job execution.
 * @param {string} jobRunId - ID of the Fabric job run.
 * @returns {Object} - Object containing job status information.
 */
async function checkFabricSparkJobStatus(projectName, projectVersion, dataFlowName, batchId, jobRunId) {
    try {
        console.log(`[Fabric-Spark] Checking status for job: ${jobRunId}`);
        
        if (!process.env.FABRIC_STATUS_CHECKER_FUNCTION_URL) {
            return {
                success: false,
                error: 'Missing FABRIC_STATUS_CHECKER_FUNCTION_URL environment variable'
            };
        }
        
        // Construct payload for status checker
        const payload = {
            jobRunId: jobRunId,
            storagePath: fabricStoragePath,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            batchID: batchId,
            execType: 'fabric'
        };
        
        // Call Fabric status checker Azure Function
        const response = await axios.post(process.env.FABRIC_STATUS_CHECKER_FUNCTION_URL, payload, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (response.status === 200) {
            const data = response.data;
            
            return {
                success: true,
                status: data.status,
                completedOn: data.completedOn,
                nodes: data.nodes || [],
                error: data.error
            };
        } else {
            return {
                success: false,
                error: 'Failed to get job status'
            };
        }
        
    } catch (error) {
        console.error('[Fabric-Spark] Error checking status:', error);
        return {
            success: false,
            error: error.message || 'Error checking Fabric Spark job status'
        };
    }
}

/**
 * Gets the output files from a Fabric Spark job execution.
 * Uses the same storage interface as Azure ADLS.
 * 
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {string} batchId - Batch ID of the job execution.
 * @returns {Object} - Object containing job outputs with filenames as keys.
 */
async function getFabricSparkJobOutputs(projectName, projectVersion, dataFlowName, batchId) {
    try {
        // Use the existing ADLS interface for getting outputs
        // Fabric uses OneLake which is ADLS-compatible
        const adlsInterface = require('./Azure_ADLS_Interface_PySparkService.js');
        return await adlsInterface.getPySparkJobOutputs(projectName, projectVersion, dataFlowName, batchId);
        
    } catch (error) {
        console.error('[Fabric-Spark] Error getting outputs:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

module.exports = {
    startPySparkJob: startFabricSparkJob,
    checkPySparkJobStatus: checkFabricSparkJobStatus,
    getPySparkJobOutputs: getFabricSparkJobOutputs
};
