// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const adlsfh = require('./Azure_ADLS_Interface_FileHandler.js');

// Import utility to handle files
const fp = require('../utilities/fileParser.js');


/**
 * Gets the output files from a PySpark job execution.
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {string} batchId - Batch ID of the job execution.
 * @returns {Object} - Object containing job outputs with filenames as keys.
 */
async function getPySparkJobOutputs(projectName, projectVersion, dataFlowName, batchId) {
    try {
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !batchId) {
            return {
                success: false,
                error: 'Missing required parameters'
            };
        }

        // Get container name from env
        const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;

        // Construct the base prefix path (use forward slashes for ADLS paths)
        const basePrefix = path.posix.join(
            process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA,
            projectName,
            projectVersion,
            dataFlowName,
            batchId.toString()
        );

        // Check if status.json exists
        try {
            const statusPath = path.posix.join(basePrefix, 'status.json');
            await adlsfh.getObject(null, containerName, statusPath, true);
        } catch (error) {
            return {
                success: false,
                error: 'Job execution not completed - status.json not found'
            };
        }

        // Construct the node outputs prefix path
        const nodeOutputsPrefix = path.posix.join(basePrefix, 'node_outputs');

        // List all objects in the output directory
        const objects = await adlsfh.listObjects(null, containerName, nodeOutputsPrefix);
        
        if (!objects || objects.length === 0) {
            return {
                success: false,
                error: 'No output files found in node_outputs directory'
            };
        }

        // Get contents of each file
        const outputs = {};
        for (const key of objects) {
            try {
                // Get the filename without .json extension
                const filename = path.basename(key, '.json');
                
                // Get the file contents
                const contents = await adlsfh.getObject(
                    null,
                    containerName, 
                    key,
                    true // asString parameter
                );

                // Parse JSON content
                outputs[filename] = JSON.parse(contents);
            } catch (error) {
                console.error(`Error reading file ${key}:`, error);
                // Continue with other files even if one fails
            }
        }

        return {
            success: true,
            outputs
        };

    } catch (error) {
        console.error('Error getting job outputs:', {
            message: error.message,
            stack: error.stack
        });

        return {
            success: false,
            error: error.message || 'Error occurred while getting job outputs'
        };
    }
}

/**
 * Gets the output file for a specific node from a PySpark job execution.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} batchId - Batch ID of the job execution
 * @param {Object} node - Node object containing id, name, and type
 * @returns {Object} - Object containing job output for the specific node
 */
async function getPySparkNodeOutput(projectName, projectVersion, dataFlowName, batchId, node) {
    try {
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !batchId || !node) {
            return {
                success: false,
                error: 'Missing required parameters'
            };
        }

        // Get container name from env
        const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;

        // Construct the base prefix path
        const basePrefix = path.posix.join(
            process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA,
            projectName,
            projectVersion,
            dataFlowName,
            batchId.toString()
        );

        // Check if status.json exists and get error if present
        try {
            const statusPath = path.posix.join(basePrefix, 'status.json');
            const statusContent = await adlsfh.getObject(null, containerName, statusPath, true);
            const executionStatus = JSON.parse(statusContent);

            // If status exists and shows failure for this node, return the error
            const nodeStatus = executionStatus.nodes?.find(n => n.dataframe === node.nodeName);
            if (nodeStatus?.status === 'error') {
                return {
                    success: false,
                    error: nodeStatus.error || 'Node execution failed'
                };
            }
        } catch (error) {
            return {
                success: false,
                error: 'Job execution not completed - status.json not found'
            };
        }

        // Construct the node output file path
        const nodeOutputPath = path.posix.join(basePrefix, 'node_outputs', `${node.nodeName}.json`);

        // Get the node output file
        const nodeOutputContent = await adlsfh.getObject(null, containerName, nodeOutputPath, true);
        const nodeOutput = JSON.parse(nodeOutputContent);

        return {
            success: true,
            output: nodeOutput
        };

    } catch (error) {
        console.error('Error getting node output:', {
            message: error.message,
            stack: error.stack
        });

        return {
            success: false,
            error: error.message || 'Error occurred while getting node output'
        };
    }
}

/**
 * Gets the execution logs from a PySpark job.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} batchId - Batch ID of the job execution
 * @returns {Object} - Object containing execution logs
 */
async function getPySparkExecutionLogs(projectName, projectVersion, dataFlowName, batchId) {
    try {
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !batchId) {
            return {
                success: false,
                error: 'Missing required parameters'
            };
        }

        // Get container name from env
        const containerName = process.env.EXEC_PYSPARK_ADLS_CONTAINER_NAME;

        // Construct the logs path
        const logsPath = path.posix.join(
            process.env.EXEC_PYSPARK_ADLS_PREFIX_OP_DATA,
            projectName,
            projectVersion,
            dataFlowName,
            batchId.toString(),
            'execution.log'
        );

        // Get the logs file
        const logsContent = await adlsfh.getObject(null, containerName, logsPath, true);

        return {
            success: true,
            logs: logsContent
        };

    } catch (error) {
        console.error('Error getting execution logs:', {
            message: error.message,
            stack: error.stack
        });

        return {
            success: false,
            error: error.message || 'Error occurred while getting execution logs'
        };
    }
}

module.exports = {
    getPySparkJobOutputs,
    getPySparkNodeOutput,
    getPySparkExecutionLogs
};
