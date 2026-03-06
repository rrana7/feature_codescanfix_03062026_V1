'use strict';

const express = require('express');
const router = express.Router();

// Import MongoDB interface for Projects
const mip = require('../interfaces/MongoDB_Interface_Projects.js');

// Import execution utilities
const ens = require('../utilities/executeNodeSQL.js');
const gf = require('../utilities/graphFunctions.js');

/**
 * POST /invoke/:endpointName
 * 
 * Public endpoint that executes a data flow exposed as an API.
 * Looks up the data flow by its API endpoint suffix, executes all nodes
 * in topological order, and returns the configured response.
 * 
 * Request body fields are merged into the flow's environment variables,
 * allowing callers to pass dynamic parameters.
 * 
 * Response type is determined by the flow's apiSettings.responseConfig:
 * - "all": returns results from all nodes
 * - "last": returns only the last node's result
 * - "selected": returns only results from selected node IDs
 */
router.post('/invoke/:endpointName', async (req, res) => {
    try {
        const { endpointName } = req.params;

        // Validate endpoint name
        if (!endpointName || typeof endpointName !== 'string') {
            return res.status(400).json({ error: 'Invalid endpoint name.' });
        }

        // Find the data flow by API endpoint
        const flowDoc = await mip.findDataFlowByApiEndpoint(endpointName);

        if (!flowDoc) {
            return res.status(404).json({ error: `No API endpoint found for: ${endpointName}` });
        }

        const apiSettings = flowDoc.data.apiSettings;

        if (!apiSettings || !apiSettings.enabled) {
            return res.status(404).json({ error: `API endpoint is not enabled: ${endpointName}` });
        }

        // Parse the flow
        if (!flowDoc.data || !flowDoc.data.flow) {
            return res.status(500).json({ error: 'Data flow has no flow definition.' });
        }

        const flowData = JSON.parse(flowDoc.data.flow);
        const sortedNodes = gf.topologicalSort(flowData);
        const edges = flowData.edges;

        // Build environment variables: merge flow envVars with request body attributes
        const envVars = { ...(flowDoc.data.envVars || {}) };
        const settings = flowDoc.data.settings || {};

        // Map request body attributes to environment variables based on apiSettings
        if (apiSettings.requestAttributes && Array.isArray(apiSettings.requestAttributes)) {
            for (const attr of apiSettings.requestAttributes) {
                if (attr.name && req.body.hasOwnProperty(attr.name)) {
                    envVars[attr.name] = req.body[attr.name];
                }
            }
        }

        // Execute nodes in topological order
        const executionResults = {};
        let executionFailed = false;
        let failureError = null;

        for (const node of sortedNodes) {
            try {
                const inputData = gf.getNodeInputData(node, edges, sortedNodes, executionResults);
                const outputData = await ens.executeNode(
                    flowDoc.projectName,
                    flowDoc.projectVersion,
                    flowDoc.name,
                    node,
                    inputData,
                    envVars,
                    settings,
                    executionResults
                );

                executionResults[node.id] = {
                    success: true,
                    data: outputData,
                    inputData
                };
            } catch (error) {
                executionResults[node.id] = {
                    success: false,
                    error: error.message,
                    inputData: {}
                };
                executionFailed = true;
                failureError = error.message;
                break;
            }
        }

        if (executionFailed) {
            return res.status(500).json({
                error: 'Flow execution failed.',
                details: failureError
            });
        }

        // Build response based on apiSettings.responseType
        const responseType = apiSettings.responseType || 'last';
        const response = buildResponse(responseType, apiSettings, sortedNodes, executionResults);

        return res.json(response);

    } catch (error) {
        console.error('[Invoke API Error]', error.message, error.stack);
        return res.status(500).json({ error: 'Internal server error.' });
    }
});

/**
 * GET /invoke/check-endpoint/:endpointName
 * 
 * Checks whether an API endpoint suffix is already in use by another flow.
 * Used by the frontend to validate uniqueness before saving API settings.
 * 
 * Query params:
 *   - excludeProject: project name to exclude from the check
 *   - excludeFlow: flow name to exclude from the check
 */
router.get('/invoke/check-endpoint/:endpointName', async (req, res) => {
    try {
        const { endpointName } = req.params;
        const { excludeProject, excludeFlow } = req.query;

        const existingFlow = await mip.findDataFlowByApiEndpoint(endpointName);

        // If found, check whether it's the same flow (i.e. the one being edited)
        const isSameFlow = existingFlow
            && existingFlow.projectName === excludeProject
            && existingFlow.name === excludeFlow;

        const available = !existingFlow || isSameFlow;

        return res.json({
            available,
            usedBy: available ? null : {
                projectName: existingFlow.projectName,
                flowName: existingFlow.name
            }
        });
    } catch (error) {
        console.error('[Check Endpoint Error]', error.message);
        return res.status(500).json({ error: 'Failed to check endpoint availability.' });
    }
});

/**
 * Builds the response payload based on the API settings response configuration.
 * 
 * @param {string} responseType - One of 'none', 'all', 'last', or 'selected'
 * @param {Object} apiSettings - The API settings from the data flow
 * @param {Array} sortedNodes - Topologically sorted nodes
 * @param {Object} executionResults - Results keyed by node ID
 * @returns {Object} - The response payload
 */
function buildResponse(responseType, apiSettings, sortedNodes, executionResults) {
    const results = {};

    switch (responseType) {
        case 'none': {
            break;
        }
        case 'all': {
            for (const node of sortedNodes) {
                const result = executionResults[node.id];
                if (result && result.success && result.data) {
                    const alias = result.data.alias || node.props?.alias || node.id;
                    results[alias] = result.data.data || [];
                }
            }
            break;
        }
        case 'selected': {
            const selectedNodeIds = apiSettings.selectedResponseNodes || [];
            for (const nodeId of selectedNodeIds) {
                const result = executionResults[nodeId];
                if (result && result.success && result.data) {
                    const alias = result.data.alias || nodeId;
                    results[alias] = result.data.data || [];
                }
            }
            break;
        }
        case 'last':
        default: {
            const lastNode = sortedNodes[sortedNodes.length - 1];
            const result = executionResults[lastNode?.id];
            if (result && result.success && result.data) {
                const alias = result.data.alias || lastNode.props?.alias || lastNode.id;
                results[alias] = result.data.data || [];
            }
            break;
        }
    }

    return { results };
}

module.exports = router;
