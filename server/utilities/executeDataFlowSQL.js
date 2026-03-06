// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Import custom code library to execute sub-flows
const { topologicalSort, partialTopologicalSort } = require('./graphFunctions.js');

// Import library to normalize nodes
const { normalizeNodes } = require('./normalizeNodes.js');

// Import interface functions for pyspark service
const pss_lambda = require('../interfaces/AWS_Lambda_Interface_PySparkService.js');
const pss_glue = require('../interfaces/AWS_Glue_Interface_PySparkService.js');
// Import cloud platform PySpark service interface (auto-selects AWS/Azure based on STORAGE_PROVIDER env)
const pss_cloud = require('../interfaces/CloudPlatform_Interface_PySparkService.js');

// Import custom code library functions
const { getHeaders } = require('./dataHelperFunctions.js');

// Global configurations
const SQL_EXEC_STATUS_CHECK_INTERVAL = 5000; // milliseconds

// Max number of records per node
const EXEC_MAX_RECORDS = process.env.EXEC_MAX_RECORDS 
    ? parseInt(process.env.EXEC_MAX_RECORDS) 
    : 1000; // default to 1000 if not set

    
/**
 * Starts execution of a data flow using the configured SQL execution engine.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {Object} flowData - Flow data containing nodes and environment variables
 * @returns {Object} - Object containing:
 *   - success: boolean indicating if start was successful
 *   - execEngine: string indicating which engine is being used
 *   - batchId: string identifier for the batch
 *   - jobId: string identifier for the job
 *   - nodes: array of normalized nodes
 *   - error: string error message if success is false
 */
async function startDataFlowExecution(projectName, projectVersion, dataFlowName, flowData) {
    try {
        // Parse and prepare flow data
        const parsedData = JSON.parse(flowData.data.flow);
        const lastNode = flowData.data.lastNode;
        const sortedNodes = lastNode ? partialTopologicalSort(parsedData, lastNode) : topologicalSort(parsedData);
        const edges = parsedData.edges;
        const envVars = flowData.data.envVars || {};
        const settings = flowData.data.settings || {};
        const execEngine = settings.executionEngineType;

        // Get normalized list of nodes
        const normalizedNodes = await normalizeNodes(projectName, projectVersion, sortedNodes, edges, envVars, execEngine);

        // Route to appropriate engine handler
        switch (execEngine) {
            case 'pyspark-lambda': {
                return await startPySparkExecution_Lambda(projectName, projectVersion, dataFlowName, normalizedNodes, envVars);
            }
            case 'pyspark-glue': {
                return await startPySparkExecution_Glue(projectName, projectVersion, dataFlowName, normalizedNodes, envVars);
            }
            default: {
                throw new Error(`Unsupported execution engine: ${execEngine}`);
            }
        }
    } catch (error) {
        console.error('Error starting data flow:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Checks the status of a running data flow execution.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} execEngine - Type of execution engine being used
 * @param {string} batchId - Identifier for the batch
 * @param {string} jobId - Identifier for the job
 * @returns {Object} - Object containing:
 *   - success: boolean indicating if status check was successful
 *   - execEngine: string indicating which engine was used
 *   - status: string indicating current job status
 *   - inProgress: boolean indicating if job is still running
 *   - progress: number indicating completion percentage (if available)
 *   - error: string error message if success is false
 */
async function checkDataFlowStatus(projectName, projectVersion, dataFlowName, execEngine, batchId, jobId) {
    try {
        switch (execEngine) {
            case 'pyspark-lambda': {
                return await checkPySparkStatus_Lambda(projectName, projectVersion, dataFlowName, batchId);
            }
            case 'pyspark-glue': {
                return await checkPySparkStatus_Glue(projectName, projectVersion, dataFlowName, batchId, jobId);
            }
            default: {
                throw new Error(`Unsupported execution engine: ${execEngine}`);
            }
        }
    } catch (error) {
        console.error('Error checking data flow status:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Retrieves the results of a completed data flow execution.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} execEngine - Type of execution engine being used
 * @param {string} batchId - Identifier for the batch
 * @param {Array} nodes - Array of normalized nodes
 * @returns {Object} - Object containing:
 *   - success: boolean indicating if results retrieval was successful
 *   - execEngine: string indicating which engine was used
 *   - results: object containing results for each node
 *   - error: string error message if success is false
 */
async function getDataFlowResults(projectName, projectVersion, dataFlowName, execEngine, batchId, nodes) {
    try {
        switch (execEngine) {
            case 'pyspark-lambda': 
            case 'pyspark-glue': {
                return await getPySparkResults(projectName, projectVersion, dataFlowName, batchId, nodes, execEngine);
            }
            default: {
                throw new Error(`Unsupported execution engine: ${execEngine}`);
            }
        }
    } catch (error) {
        console.error('Error getting data flow results:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Retrieves the result of a single node from a completed data flow execution.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} execEngine - Type of execution engine being used
 * @param {string} batchId - Identifier for the batch
 * @param {Object} node - Node object containing nodeId, nodeName, and type
 * @returns {Object} - Object containing:
 *   - success: boolean indicating if result retrieval was successful
 *   - execEngine: string indicating which engine was used
 *   - result: object containing result for the node
 *   - error: string error message if success is false
 */
async function getDataFlowNodeResult(projectName, projectVersion, dataFlowName, execEngine, batchId, node) {
    try {
        switch (execEngine) {
            case 'pyspark-lambda':
            case 'pyspark-glue': {
                return await getPySparkNodeResult(projectName, projectVersion, dataFlowName, batchId, node, execEngine);
            }
            default: {
                throw new Error(`Unsupported execution engine: ${execEngine}`);
            }
        }
    } catch (error) {
        console.error('Error getting data flow node result:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * PySpark-specific execution starter for Lambda
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {Array} nodes - Array of normalized nodes
 * @param {Object} envVars - Data flow environment variables
 * @returns {Object} - Object containing execution start details
 */
async function startPySparkExecution_Lambda(projectName, projectVersion, dataFlowName, nodes, envVars) {
    // Sync or async execution?
    const execType = process.env.EXEC_PYSPARK_LAMBDA_EXEC_TYPE;
    
    // Start the Lambda
    let startResult;
    if (execType === 'sync') {
        startResult = await pss_lambda.startPySparkJobSync(projectName, projectVersion, dataFlowName, nodes, envVars);
    } else {
        startResult = await pss_lambda.startPySparkJob(projectName, projectVersion, dataFlowName, nodes, envVars);
    }

    if (!startResult.success) {
        throw new Error(startResult.error);
    }

    // Recursive helper function to standardize node structure
    const standardizeNode = (node) => {
        const standardizedNode = {
            nodeId: node.nodeId,
            nodeType: node.nodeType,
            nodeName: node.dataframe,
            dataFlowName: node.parentFlow || dataFlowName,
            childNodes: []
        };

        // Recursively standardize child nodes if they exist
        if (Array.isArray(node.childNodes) && node.childNodes.length > 0) {
            standardizedNode.childNodes = node.childNodes.map(childNode => standardizeNode(childNode));
        }

        return standardizedNode;
    }

    return {
        success: true,
        execEngine: 'pyspark-lambda',
        batchId: startResult.batchId,
        jobId: startResult.jobId,
        nodes: (nodes || []).map((node) => standardizeNode(node))
    };
}

/**
 * PySpark-specific execution starter for Glue
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {Array} nodes - Array of normalized nodes
 * @param {Object} envVars - Data flow environment variables
 * @returns {Object} - Object containing execution start details
 */
async function startPySparkExecution_Glue(projectName, projectVersion, dataFlowName, nodes, envVars) {
    const startResult = await pss_glue.startPySparkJob(projectName, projectVersion, dataFlowName, nodes, envVars);

    if (!startResult.success) {
        throw new Error(startResult.error);
    }

    // Recursive helper function to standardize node structure
    const standardizeNode = (node) => {
        const standardizedNode = {
            nodeId: node.nodeId,
            nodeType: node.nodeType,
            nodeName: node.dataframe,
            dataFlowName: node.parentFlow || dataFlowName,
            childNodes: []
        };

        // Recursively standardize child nodes if they exist
        if (Array.isArray(node.childNodes) && node.childNodes.length > 0) {
            standardizedNode.childNodes = node.childNodes.map(childNode => standardizeNode(childNode));
        }

        return standardizedNode;
    }

    return {
        success: (!!startResult.jobId && !!startResult.batchId),
        execEngine: 'pyspark-glue',
        batchId: startResult.batchId,
        jobId: startResult.jobId,
        nodes: (nodes || []).map((node) => standardizeNode(node))
    };
}

/**
 * PySpark-specific status checker for Lambda
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} batchId - Identifier for the batch
 * @param {string} jobId - Identifier for the job
 * @returns {Object} - Object containing status details
 */
async function checkPySparkStatus_Lambda(projectName, projectVersion, dataFlowName, batchId) {
    const statusResult = await pss_lambda.checkPySparkJobStatus(projectName, projectVersion, dataFlowName, batchId);

    return {
        execEngine: 'pyspark-lambda',
        success: statusResult.success,
        status: statusResult.status,
        executedNodes: statusResult.executedNodes,
        error: statusResult.error
    };
}

/**
 * PySpark-specific status checker for Glue
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} batchId - Identifier for the batch
 * @param {string} jobId - Identifier for the job
 * @returns {Object} - Object containing status details
 */
async function checkPySparkStatus_Glue(projectName, projectVersion, dataFlowName, batchId, jobId) {
    const statusResult = await pss_glue.checkPySparkJobStatus(projectName, projectVersion, dataFlowName, batchId, jobId);

    return {
        execEngine: 'pyspark-glue',
        success: statusResult.success,
        status: statusResult.status,
        executedNodes: statusResult.executedNodes,
        error: statusResult.error
    };
}

/**
 * PySpark-specific results getter
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} batchId - Identifier for the batch
 * @param {Array} nodes - Array of normalized nodes
 * @param {string} execEngine - Type of execution engine being used
 * @returns {Object} - Object containing execution results
 */
async function getPySparkResults(projectName, projectVersion, dataFlowName, batchId, nodes, execEngine) {
    const outputsResult = await pss_cloud.getPySparkJobOutputs(projectName, projectVersion, dataFlowName, batchId);

    if (!outputsResult.success) {
        throw new Error(outputsResult.error);
    }

    const results = nodes.reduce((acc, node) => {
        const nodeOutput = outputsResult.outputs[node.nodeName];
        acc[node.nodeId] = formatNodeResult(
            node,
            !!nodeOutput,
            nodeOutput,
            nodeOutput ? null : 'No output data found for node'
        );
        return acc;
    }, {});

    return {
        success: true,
        execEngine: execEngine,
        results
    };
}

/**
 * PySpark-specific result getter for a single node
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} batchId - Identifier for the batch
 * @param {Object} node - Node object containing nodeId, nodeName, and type
 * @param {string} execEngine - Type of execution engine being used
 * @returns {Object} - Object containing execution result for the node
 */
async function getPySparkNodeResult(projectName, projectVersion, dataFlowName, batchId, node, execEngine) {
    const outputResult = await pss_cloud.getPySparkNodeOutput(projectName, projectVersion, dataFlowName, batchId, node);

    const result = formatNodeResult(
        node,
        outputResult.success,
        outputResult.data,
        outputResult.success ? null : outputResult.error
    );

    return {
        success: true,
        execEngine: execEngine,
        result
    };
}

/**
 * Helper function to format node results with a maximum number of records
 * @param {Object} node - Node object containing execution details
 * @param {boolean} success - Whether the node execution was successful
 * @param {Object|null} data - The data output from the node
 * @param {string|null} error - Error message if execution failed
 * @returns {Object} - Formatted node result object with limited records
 */
function formatNodeResult(node, success, data = null, error = null) {
    let limitedData = null;
    let totalRecords = 0;
    let hasMoreRecords = false;

    if (data) {
        totalRecords = Array.isArray(data) ? data.length : 0;
        hasMoreRecords = totalRecords > EXEC_MAX_RECORDS;
        limitedData = Array.isArray(data) 
            ? data.slice(0, EXEC_MAX_RECORDS) 
            : data;
    }

    return {
        dataFlowName: node.dataFlowName,
        nodeId: node.nodeId,
        alias: node.nodeName,
        success,
        error,
        data: limitedData ? {
            nodeId: node.nodeId,
            alias: node.nodeName,
            data: limitedData,
            headers: getHeaders(limitedData),
            metadata: {
                totalRecords,
                returnedRecords: limitedData.length,
                hasMoreRecords,
                recordLimit: EXEC_MAX_RECORDS
            }
        } : null
    };
}

/**
 * Original function maintained for backward compatibility. Executes a complete data flow
 * from start to finish, including polling for completion.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {Object} flowData - Flow data containing nodes and environment variables
 * @returns {Object} - Object containing execution results for each node
 * @throws {Error} If execution fails at any stage
 */
async function executeDataFlow(projectName, projectVersion, dataFlowName, flowData) {
    try {
        // Start execution
        const startResult = await startDataFlowExecution(
            projectName, 
            projectVersion, 
            dataFlowName, 
            flowData
        );

        if (!startResult.success) {
            throw new Error(startResult.error);
        }

        // Poll for completion
        while (true) {
            const statusResult = await checkDataFlowStatus(
                projectName,
                projectVersion,
                dataFlowName,
                startResult.execEngine,
                startResult.batchId,
                startResult.jobId
            );

            if (!statusResult.success) {
                throw new Error(statusResult.error);
            }

            if (statusResult.status === 'SUCCEEDED') {
                break;
            } else if (!statusResult.inProgress) {
                throw new Error(`Job failed with status: ${statusResult.status}`);
            }

            await new Promise(resolve => 
                setTimeout(resolve, SQL_EXEC_STATUS_CHECK_INTERVAL)
            );
        }

        // Get results
        const resultsResponse = await getDataFlowResults(
            projectName,
            projectVersion,
            dataFlowName,
            startResult.execEngine,
            startResult.batchId,
            startResult.nodes
        );

        if (!resultsResponse.success) {
            throw new Error(resultsResponse.error);
        }

        return resultsResponse.results;

    } catch (error) {
        console.error('Error executing data flow:', error);
        throw error;
    }
}

module.exports = {
    startDataFlowExecution,
    checkDataFlowStatus,
    getDataFlowResults,
    getDataFlowNodeResult,
    executeDataFlow
};
