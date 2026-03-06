// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Import utilities to execute nodes
const ens = require('./executeNodeSQL.js');
const enjs = require('./executeNodeJS.js');

// Import custom code library to get input data
const { getNodeInputData } = require('./graphFunctions.js');

/**
 * Executes a flow by processing all nodes in topological order
 * @param {string} projectType - The type of the project
 * @param {string} projectName - The name of the project
 * @param {string} projectVersion - The version of the project
 * @param {string} flowName - The name of the flow
 * @param {Array<Node>} sortedNodes - Array of nodes sorted in execution order
 * @param {Array<Edge>} edges - Array of edges connecting the nodes
 * @param {Object} dataFlowEnvVars - Environment variables for the flow
 * @returns {Promise<Object>} Object containing execution results for each node
 */
async function executeFlow(projectType, projectName, projectVersion, flowName, sortedNodes, edges, dataFlowEnvVars, dataFlowSettings) {
    const executionResults = {};

    for (const node of sortedNodes) {
        try {
            const inputData = getNodeInputData(node, edges, sortedNodes, executionResults);

            // Filter out skipped inputs; only skip this node if ALL inputs are skipped
            const validInputs = {};
            let hasValidInput = false;
            for (const [key, val] of Object.entries(inputData)) {
                if (val && !val.skip) {
                    validInputs[key] = val;
                    hasValidInput = true;
                }
            }
            if (!hasValidInput && Object.keys(inputData).length > 0) {
                executionResults[node.id] = {
                    success: true,
                    data: { nodeId: node.id, alias: node.props?.alias, data: [], headers: [], skip: true },
                    inputData
                };
                continue;
            }

            const outputData = await executeNode(
                projectType,
                projectName,
                projectVersion,
                flowName,
                node,
                validInputs,
                dataFlowEnvVars,
                dataFlowSettings
            );

            executionResults[node.id] = {
                success: true,
                data: outputData,
                inputData
            };

        } catch (error) {
            console.error(`Error executing node ${node.id}:`, error);
            executionResults[node.id] = {
                success: false,
                error: error.message,
                inputData: {}
            };
        }
    }

    return executionResults;
}

/**
 * Helper function to execute a node
 * @param {string} projectType - The type of project
 * @param {string} projectName - The name of the project
 * @param {string} projectVersion - The version of the project
 * @param {string} dataFlowName - The name of the data flow
 * @param {Object} node - The node to execute
 * @param {Object} inputData - Input data for the node
 * @param {Object} dataFlowEnvVars - Environment variables
 * @param {Object} dataFlowSettings - Flow settings
 * @returns {Promise<Array>} - A promise that resolves to the execution results
 */
async function executeNode(projectType, projectName, projectVersion, dataFlowName, node, inputData, dataFlowEnvVars, dataFlowSettings) {
    if (projectType === 'rules') {
        return await enjs.executeNode(projectName, projectVersion, dataFlowName, node, inputData);
    } else {
        return await ens.executeNode(projectName, projectVersion, dataFlowName, node, inputData, dataFlowEnvVars, dataFlowSettings);
    }
}

module.exports = {
    executeFlow,
    executeNode
};
