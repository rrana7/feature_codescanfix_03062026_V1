// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Import module to execute I/O nodes
const enio = require('./executeNodeIO.js');

// Import custom code library functions
const jso = require('./jsOperations.js');
const { getHeaders } = require('./dataHelperFunctions.js');


/**
 * Main function to execute a node based on its type.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} [inputData={}] - The data payload passed between nodes, defaults to an empty object.
 * @returns {Promise<Object|null>} - A promise that resolves to the execution result of the node or null if the node type is not recognized.
 */
async function executeNode(projectName, projectVersion, dataFlowName, node, inputData = {}) {
    if (node && node.id && node.props) {
        switch (node.type) {
            case 'input-file':
                return await enio.executeInputFileNode(projectName, projectVersion, dataFlowName, node);
            case 'output-file':
                return await enio.executeOutputFileNode(projectName, projectVersion, dataFlowName, node, inputData);
            case 'input-database':
                return await enio.executeInputDatabaseNode(node);
            case 'output-database':
                return await enio.executeOutputDatabaseNode(node, inputData);
            case 'decision-table':
                return await executeDecisionTableNode(dataFlowName, node, inputData);
            case 'pre-condition':
                return await executePreConditionNode(dataFlowName, node, inputData);
            case 'process':
                return {};
            default:
                throw new Error('[Node Execution Error] Cannot execute unsupported node type');
        }
    } else {
        throw new Error('[Node Execution Error] Node properties not found');
    }
}

/**
 * Executes a Decision Table node by generating and running an SQL SELECT query based on the node's decision table configuration.
 * 
 * @param {Object} node - The Decision Table node containing necessary properties.
 * @param {Object} inputData - An object mapping node IDs to their input data, used to retrieve the source data for the decision table.
 * @returns {Promise<Object>} A promise that resolves to an object containing the transformed data and metadata.
 */
async function executeDecisionTableNode(dataFlowName, node, inputData) {
    const { sourceName } = node.props;

    // Prep source information
    const sourceNode = inputData[sourceName.id] || {};
    const sourceData = sourceNode.data || [];

    // Compile data model based on source data
    let dataModel;
    try {
        dataModel = jso.createDataModel(node, sourceData);
    } catch (error) {
        console.error(error);
        throw new Error(`[Node Execution Error] Failed to create data model for decision table`);
    }

    // Turn decision table into JavaScript code
    let jsCode;
    try {
        jsCode = jso.createJS_DecisionTable(dataFlowName, 'MyProcess', node, dataModel);
    } catch (jsError) {
        console.error(jsError);
        throw new Error(`[Node Execution Error] Failed to create decision table JavaScript code`);
    }

    // Compile Data Objects to feed into JavaScript code
    let dataObjs;
    try {
        dataObjs = jso.createDataObjects(dataModel, sourceData);
    } catch (jsError) {
        console.error(jsError);
        throw new Error(`[Node Execution Error] Failed to create input data objects for decision table`);
    }

    // Loop over DataObjs and evaluate to create output
    const transformedData = [];
    try {
        for (const dataObj of dataObjs) {
            // Execute decision table logic
            jso.evaluateJS(jsCode, dataObj);
    
            // Transform dataObj back to a flat row
            const newRow = jso.createOutputRow(dataObj);
    
            // Push new row to output array
            transformedData.push(newRow);
        }
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute decision table JavaScript code:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: transformedData,
        headers: getHeaders(transformedData)
    };
}

/**
 * Executes a Data Filter node by generating and running an SQL SELECT query based on the node's filter conditions.
 * 
 * @param {Object} node - The Data Filter node containing necessary properties.
 * @param {Object} inputData - An object mapping node IDs to their input data, used to retrieve the source data for the filter.
 * @returns {Promise<Object>} A promise that resolves to an object containing the filtered data and metadata.
 */
async function executePreConditionNode(dataFlowName, node, inputData) {
    const { sourceName } = node.props;

    // Prep source information
    const sourceNode = inputData[sourceName.id] || {};
    const sourceData = sourceNode.data || [];

    // Compile data model based on source data
    let dataModel;
    try {
        dataModel = jso.createDataModel(node, sourceData);
    } catch (error) {
        console.error(error);
        throw new Error(`[Node Execution Error] Failed to create data model for pre condition`);
    }

    // Turn decision table into JavaScript code
    let jsCode;
    try {
        jsCode = jso.createJS_Precondition(dataFlowName, node);
    } catch (jsError) {
        console.error(jsError);
        throw new Error(`[Node Execution Error] Failed to create pre condition JavaScript code`);
    }

    // Compile Data Objects to feed into JavaScript code
    let dataObjs;
    try {
        dataObjs = jso.createDataObjects(dataModel, sourceData);
    } catch (jsError) {
        console.error(jsError);
        throw new Error(`[Node Execution Error] Failed to create input data objects for pre condition`);
    }

    // Loop over DataObjs and evaluate to create output
    const transformedData = [];
    try {
        for (const dataObj of dataObjs) {    
            // Execute decision table logic
            const { endProcess } = jso.evaluateJS(jsCode, dataObj);
    
            // Push new row if precondition is met
            if (!endProcess) {
                // Transform dataObj back to a flat row
                const newRow = jso.createOutputRow(dataObj);
        
                // Push new row to output array
                transformedData.push(newRow);
            }
        }
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute pre condition JavaScript code:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: transformedData,
        headers: getHeaders(transformedData),
        skip: transformedData.length === 0
    };
}

module.exports = {
    executeNode
};