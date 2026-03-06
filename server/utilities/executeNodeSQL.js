// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const https = require('https');
const axios = require('axios');

// Create an Axios instance with custom https agent
const axiosInstance = axios.create({
    httpsAgent: new https.Agent({
        rejectUnauthorized: false // Disable SSL verification for self-signed certificates
    })
});

// Import module to execute I/O nodes
const enio = require('./executeNodeIO.js');

// Import module to execute agent nodes
const { executeAgentNode } = require('./executeAgentNode.js');

// Import interface to run SQL queries
let so;

// Import custom code library functions
const { getHeaders } = require('./dataHelperFunctions.js');

// Import custom code library to execute sub-flows
const { topologicalSort, getNodeInputData } = require('./graphFunctions.js');

// Import interface to read from DB
const { readDataFlow } = require('../interfaces/MongoDB_Interface_Projects.js');

// Import module for env var management
const { lookupEnvVarsForNode } = require('./manageEnvVars.js');

/**
 * Main function to execute a node based on its type.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} [inputData={}] - The data payload passed between nodes, defaults to an empty object.
 * @param {Object} [envVars={}] - Environment variables
 * @param {Object} [settings={}] - Flow settings
 * @returns {Promise<Object|null>} - A promise that resolves to the execution result of the node or null if the node type is not recognized.
 */
async function executeNode(projectName, projectVersion, dataFlowName, node, inputData = {}, envVars = {}, settings = {}) {
    if (node && node.id && node.props) {
        // Lookup SQL execution engine
        const execEngine = settings.executionEngineType || 'alasql';
        so = getSqlOperationsModule(execEngine);

        // Lookup environment variable references in props
        lookupEnvVarsForNode(node, envVars);

        // Execute node based on type
        switch (node.type) {
            case 'input-file':
                return await enio.executeInputFileNode(projectName, projectVersion, dataFlowName, node);
            case 'output-file':
                return await enio.executeOutputFileNode(projectName, projectVersion, dataFlowName, node, inputData);
            case 'agent':
                return await executeAgentNode(projectName, projectVersion, dataFlowName, node, inputData);
            case 'replicate-file':
                return await enio.executeReplicateFileNode(node);
            case 'input-database':
                return await enio.executeInputDatabaseNode(node);
            case 'output-database':
                return await enio.executeOutputDatabaseNode(node, inputData);
            case 'data-transform':
                return executeDataTransformNode(node, inputData);
            case 'data-merge':
                return await executeDataMergeNode(node, inputData);
            case 'sql-query':
                return await executeSqlQueryNode(node, inputData);
            case 'invoke-service':
                return await executeInvokeServiceNode(projectName, projectVersion, node, inputData);
            case 'decision-table':
                return await executeDecisionTableNode(node, inputData);
            case 'data-filter':
                return await executeDataFilterNode(node, inputData);
            case 'data-purge':
                return executeDataPurgeNode(node, inputData);
            case 'sql-union':
                return await executeSqlUnionNode(node, inputData);
            case 'decision-point':
                return await executeDecisionPointNode(node, inputData);
            default:
                throw new Error('[Node Execution Error] Cannot execute unsupported node type');
        }
    } else {
        throw new Error('[Node Execution Error] Node properties not found');
    }
}

/**
 * Executes a data transformation node by generating and running an SQL SELECT query based on the node's column mappings.
 * 
 * @param {Object} node - The transformation node containing necessary properties.
 * @param {Object} inputData - An object mapping node IDs to their input data, used to retrieve the source data for the transformation.
 * @returns {Promise<Object>} A promise that resolves to an object containing the transformed data and metadata.
 */
async function executeDataTransformNode(node, inputData) {
    const { sourceName, columnMapping } = node.props;

    // Prep source information
    const sourceNode = inputData[sourceName.id] || {};
    const tableName = (sourceNode.alias || sourceNode.nodeId).trim().toLowerCase();
    
    // Turn column mapping in a SQL statement
    let queryText;
    try {
        queryText = so.createSQL_Transform(tableName, columnMapping);
    } catch (sqlError) {
        console.error(sqlError);
        throw new Error(`[Node Execution Error] Failed to create transformation SQL query`);
    }

    // Execute SQL for transformed data
    let transformedData;
    try {
        transformedData = await so.sqlQuery(queryText, [sourceNode]);
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute transformation SQL query:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: transformedData,
        headers: getHeaders(transformedData)
    };
}

/**
 * Executes a data-merge node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} inputData - The data payloads from the inputs to be merged.
 * @returns {Object} - An object with nodeId, alias, and merged data from inputData.
 */
async function executeDataMergeNode(node, inputData) {
    let { leftInput, rightInput } = node.props;
    
    // Normalize inputs — handle {title, value} wrapper from v-select return-object
    leftInput = leftInput?.value || leftInput;
    rightInput = rightInput?.value || rightInput;
    
    // Prep source information
    const leftId = leftInput?.id || leftInput;
    const rightId = rightInput?.id || rightInput;
    const inputData1 = inputData[leftId] || {};
    const inputData2 = inputData[rightId] || {};
    
    // Ensure normalized inputs are stored back for SQL generation
    node.props.leftInput = leftInput;
    node.props.rightInput = rightInput;

    // Detect overlapping column names between left and right tables
    // AlaSQL flattens SELECT a.*, b.* into a single object, so duplicate keys overwrite.
    // We prefix right-side duplicate columns with "right_" before the merge.
    const leftCols = inputData1.data && inputData1.data[0] ? Object.keys(inputData1.data[0]) : [];
    const rightCols = inputData2.data && inputData2.data[0] ? Object.keys(inputData2.data[0]) : [];
    const leftColsLower = new Set(leftCols.map(c => c.toLowerCase()));
    const duplicateCols = rightCols.filter(c => leftColsLower.has(c.toLowerCase()));

    // Collect join key column names (right-side) so we never rename them —
    // the SQL ON clause references the original column name in the right table.
    const joinKeyRightCols = new Set();
    const { joinKey } = node.props;
    if (Array.isArray(joinKey)) {
        joinKey.forEach(k => {
            const col = typeof k === 'string' ? k : (k.right || k.rightKey || '');
            if (col) joinKeyRightCols.add(col.toLowerCase());
        });
    } else if (typeof joinKey === 'object' && joinKey !== null) {
        const col = joinKey.right || joinKey.rightKey || '';
        if (col) joinKeyRightCols.add(col.toLowerCase());
    } else if (typeof joinKey === 'string' && joinKey) {
        joinKeyRightCols.add(joinKey.toLowerCase());
    }

    // If there are duplicate columns, rename them in the right-side data
    // but SKIP join key columns so the ON clause can still match
    let rightDataForQuery = inputData2;
    const rightColRenameMap = {}; // original -> renamed
    if (duplicateCols.length > 0) {
        const rightAlias = (typeof rightInput === 'object' && rightInput?.alias)
            ? rightInput.alias.trim().toLowerCase()
            : (typeof rightInput === 'string' ? rightInput.trim().toLowerCase() : 'right');

        // Build rename map for duplicate columns, excluding join keys
        for (const col of duplicateCols) {
            if (!joinKeyRightCols.has(col.toLowerCase())) {
                rightColRenameMap[col] = `${rightAlias}_${col}`;
            }
        }

        // Rename columns in right-side data
        rightDataForQuery = {
            ...inputData2,
            data: inputData2.data.map(row => {
                const newRow = {};
                for (const [key, value] of Object.entries(row)) {
                    newRow[rightColRenameMap[key] || key] = value;
                }
                return newRow;
            })
        };
    }

    // Normalize join key types: ensure both sides have the same type for join columns.
    // AlaSQL does strict comparison, so number 212995 !== string "212995".
    // We detect mismatches and coerce both sides to strings.
    const normalizeJoinKeyTypes = (leftData, rightData, joinKeyProp) => {
        if (!leftData?.data?.[0] || !rightData?.data?.[0]) return;
        
        // Collect all join key pairs {left, right}
        const keyPairs = [];
        if (Array.isArray(joinKeyProp)) {
            joinKeyProp.forEach(k => {
                if (typeof k === 'string') keyPairs.push({ left: k, right: k });
                else keyPairs.push({ left: k.left || k.leftKey || '', right: k.right || k.rightKey || '' });
            });
        } else if (typeof joinKeyProp === 'object' && joinKeyProp !== null) {
            keyPairs.push({ left: joinKeyProp.left || joinKeyProp.leftKey || '', right: joinKeyProp.right || joinKeyProp.rightKey || '' });
        } else if (typeof joinKeyProp === 'string' && joinKeyProp) {
            keyPairs.push({ left: joinKeyProp, right: joinKeyProp });
        }
        
        for (const pair of keyPairs) {
            // Find actual column name (case-insensitive match)
            const leftColName = Object.keys(leftData.data[0]).find(c => c.toLowerCase() === pair.left.toLowerCase());
            const rightColName = Object.keys(rightData.data[0]).find(c => c.toLowerCase() === pair.right.toLowerCase());
            if (!leftColName || !rightColName) continue;
            
            const leftType = typeof leftData.data[0][leftColName];
            const rightType = typeof rightData.data[0][rightColName];
            
            if (leftType !== rightType) {
                console.log(`[Data-Merge] Type mismatch on join key: left "${leftColName}" is ${leftType}, right "${rightColName}" is ${rightType} — normalizing both to string`);
                leftData.data = leftData.data.map(row => ({
                    ...row,
                    [leftColName]: row[leftColName] != null ? String(row[leftColName]) : null
                }));
                rightData.data = rightData.data.map(row => ({
                    ...row,
                    [rightColName]: row[rightColName] != null ? String(row[rightColName]) : null
                }));
            }
        }
    };
    normalizeJoinKeyTypes(inputData1, rightDataForQuery, node.props.joinKey);
    
    // Turn merge into SQL
    let queryText;
    try {
        queryText = so.createSQL_Merge(node);
    } catch (sqlError) {
        console.error(sqlError);
        throw new Error(`[Node Execution Error] Failed to create merge SQL query`);
    }

    // Execute SQL for merge
    let mergedData;
    try {
        mergedData = await so.sqlQuery(queryText, [inputData1, rightDataForQuery]);
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute merge SQL query:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: mergedData,
        headers: getHeaders(mergedData)
    };
}

/**
 * Executes a sql-query node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} inputData - The data payload containing table data for the SQL query.
 * @returns {Promise<Object>} - A promise that resolves to an object with nodeId, alias, and result data from the SQL query.
 */
async function executeSqlQueryNode(node, inputData) {
    const { queryText } = node.props;
    const tableData = Object.values(inputData);
    
    let queryData;
    try {
        queryData = await so.sqlQuery(queryText, tableData);
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute SQL query:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: queryData,
        headers: getHeaders(queryData)
    };
}

/**
 * Executes a REST service node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} inputData - The data payload for the request.
 * @returns {Promise<Object>} - A promise that resolves to an object with nodeId, alias, and result data from the REST API call.
 */
async function executeInvokeServiceNode(projectName, projectVersion, node, inputData) {
    const { serviceType, dataFlowName, functionName, endpoint, requestType, contentType, requestBody, responsePath } = node.props;

    let responseData;
    const childResults = {};

    switch (serviceType) {
        case 'dataflow': {
            // Read child data flow from DB
            const childFlowDoc = await readDataFlow(projectName, projectVersion, dataFlowName);
            
            // Confirm the child data flow exists
            if (!childFlowDoc || !childFlowDoc.data || !childFlowDoc.data.flow) {
                throw new Error(`[Node Execution Error] Failed to invoke service:\n\nThe specified child data flow not found`);
            }

            // Parse the child data flow and extract nodes/edges
            const childFlowData = JSON.parse(childFlowDoc.data.flow);
            const sortedNodes = topologicalSort(childFlowData);
            const edges = childFlowData.edges;

            // Extract environment variables
            const childEnvVars = childFlowDoc.data.envVars || {};

            // Execution is successful unless error occurs
            responseData = [{ flowName: dataFlowName, success: true }];

            // Child execution results
            const childExecutionResults = {};

            // Execute the child data flow
            for (const node of sortedNodes) {
                try {
                    const inputData = getNodeInputData(node, edges, sortedNodes, childExecutionResults);
                    const outputData = await executeNode(projectName, projectVersion, dataFlowName, node, inputData, childEnvVars);
        
                    childExecutionResults[node.id] = {
                        success: true,
                        data: outputData,
                        inputData
                    };
        
                } catch (error) {
                    childExecutionResults[node.id] = {
                        success: false,
                        error: error.message,
                        inputData: {}
                    };
                    responseData = [{ flowName: dataFlowName, success: false }];
                    break;
                }
            }

            // Set child results
            childResults.name = dataFlowName;
            childResults.executionResults = childExecutionResults;

            break;
        }
        case 'function': {
            responseData = [{ success: true }];
            break;
        }
        case 'api': {
            // Determine request configuration
            const config = {
                method: requestType,
                url: endpoint
            };

            // Add body if provided
            if (requestType.toLowerCase() !== 'get' && requestBody) {
                config.headers = { 'Content-Type': `application/${contentType.toLowerCase()}` };
                config.data = JSON.parse(requestBody);
            }
            
            // Make the request
            let response;
            try {
                response = await axiosInstance(config);
            } catch (serviceError) {
                console.error(serviceError);
                throw new Error(`[Node Execution Error] Failed to invoke service:\n\n${serviceError.message}`);
            }

            // Response data handling
            responseData = response.data;

            // If responsePath is defined, extract data from the specified path
            if (responsePath) {
                // Split the path into parts and traverse the object
                const pathParts = responsePath.split('.');
                let currentData = responseData;
                
                for (const part of pathParts) {
                    if (currentData && currentData[part] !== undefined) {
                        currentData = currentData[part];
                    } else {
                        currentData = null;
                        break;
                    }
                }
                
                responseData = currentData;
            }

            // Ensure responseData is an array
            if (responseData && !Array.isArray(responseData)) {
                responseData = [responseData];
            }
            if (!responseData) {
                responseData = [];
            }
            
            break;
        }
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: responseData,
        headers: getHeaders(responseData),
        childResults
    };
}

/**
 * Executes a Decision Table node by generating and running an SQL SELECT query based on the node's decision table configuration.
 * 
 * @param {Object} node - The Decision Table node containing necessary properties.
 * @param {Object} inputData - An object mapping node IDs to their input data, used to retrieve the source data for the decision table.
 * @returns {Promise<Object>} A promise that resolves to an object containing the transformed data and metadata.
 */
async function executeDecisionTableNode(node, inputData) {
    const { sourceName } = node.props;

    // Prep source information
    const sourceNode = inputData[sourceName.id] || {};

    // Turn decision table into a SQL statement
    let queryText;
    try {
        queryText = so.createSQL_DecisionTable(node);
    } catch (sqlError) {
        console.error(sqlError);
        throw new Error(`[Node Execution Error] Failed to create decision table SQL query`);
    }

    // Execute SQL for transformed data
    let transformedData;
    try {
        transformedData = await so.sqlQuery(queryText, [sourceNode]);
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute decision table SQL query:\n\n${queryError.message}`);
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
async function executeDataFilterNode(node, inputData) {
    const { sourceName } = node.props;

    // Prep source information
    const sourceNode = inputData[sourceName.id] || {};

    // Turn filter conditions into a SQL statement
    let queryText;
    try {
        queryText = so.createSQL_DataFilter(node);
    } catch (sqlError) {
        console.error(sqlError);
        throw new Error(`[Node Execution Error] Failed to create data filter SQL query`);
    }

    // Execute SQL for filter
    let result;
    try {
        result = await so.sqlQuery(queryText, [sourceNode]);
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute data filter SQL query:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: result,
        headers: getHeaders(result),
        skip: result.length === 0
    };
}

/**
 * Executes a Data Purge node by returning only the headers from the target node's data.
 * This simulates a data purge by maintaining the structure but removing all data rows.
 * 
 * @param {Object} node - The Data Purge node containing necessary properties.
 * @param {Object} inputData - An object mapping node IDs to their input data, used to retrieve the target data structure.
 * @returns {Promise<Object>} A promise that resolves to an object containing the purged data structure (headers only).
 */
function executeDataPurgeNode(node, inputData) {
    const { targetNode } = node.props;

    // Get target node data to extract headers
    const targetData = inputData[targetNode.id];

    if (!targetData) {
        throw new Error(`[Node Execution Error] Target node data not found: ${targetNode.id}`);
    }

    // Extract headers from target data
    const headers = targetData.headers || [];

    if (!headers || headers.length === 0) {
        throw new Error(`[Node Execution Error] No headers found in target data`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: [],  // Return empty array to represent purged data
        headers,   // Maintain original headers
        skip: false // Don't skip as we want to maintain the data structure
    };
}

/**
 * Gets the appropriate SQL operations module based on execution engine.
 * @param {string} execEngine - The execution engine to use ('alasql', 'sqlite', or 'pyspark').
 * @returns {Object} - The SQL operations module.
 * @throws {Error} - If an unsupported execution engine is specified.
 */
function getSqlOperationsModule(execEngine) {
    switch (execEngine?.toLowerCase()) {
        case 'alasql': {
            return require('./alasqlOperations.js');
        }
        case 'sqlite': {
            return require('./sqliteOperations.js');
        }
        case 'pyspark':
        case 'pyspark-lambda':
        case 'pyspark-glue': {
            return require('./ansisqlOperations.js');
        }
        default: {
            throw new Error(`Unsupported SQL execution engine: ${execEngine}`);
        }
    }
}

/**
 * Executes a sql-union node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} inputData - The data payload containing table data for the SQL query.
 * @returns {Promise<Object>} - A promise that resolves to an object with nodeId, alias, and result data from the SQL query.
 */
async function executeSqlUnionNode(node, inputData) {
    
    //console.error('Debug: Node:', node);

    const { unionType } = node.props;
    const tableData = Object.values(inputData);

    //console.error('Debug: inputData:', tableData);
    //console.error(`Debug: ${unionType}`);

    // Turn union type into a SQL statement
    let queryText = '';
    try {
            tableData.forEach((item, index) => {
            const columns = Array.isArray(item.headers) ? item.headers.join(', ') : '*';
            queryText += `SELECT ${columns} FROM ${item.alias}`;
            if (index < tableData.length - 1) {
                queryText += ` ${unionType} `;
            }
        });
        //console.error('Debug: queryText:', queryText);
       } catch (sqlError) {
        console.error(sqlError);
        throw new Error(`[Node Execution Error] Failed to create a union query`);
    }

    
    let queryData;
    try {
        queryData = await so.sqlQuery(queryText, tableData);
    } catch (queryError) {
        console.error(queryError);
        throw new Error(`[Node Execution Error] Failed to execute SQL Union:\n\n${queryError.message}`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: queryData,
        headers: getHeaders(queryData)
    };
}

/**
 * Executes a Decision Point node by evaluating branch conditions against input data
 *
 * @param {Object} node - The Decision Point node containing necessary properties.
 * @param {Object} inputData - An object mapping node IDs to their input data.
 * @returns {Promise<Object>} A promise that resolves to an object containing branch results.
 */
async function executeDecisionPointNode(node, inputData) {
    const { routingMode, branches, defaultBranch } = node.props;

    // Get source data (first input)
    const sourceNode = inputData[Object.keys(inputData)[0]] || {};
    const tableName = (sourceNode.alias || sourceNode.nodeId || '').trim().toLowerCase();
    const allData = sourceNode.data || [];

    const branchResults = {};
    let firstActiveFound = false;
    const assignedRowKeys = new Set(); // for split mode row tracking

    // Evaluate each branch in order
    for (let i = 0; i < branches.length; i++) {
        const branch = branches[i];
        const branchLabel = branch.label;

        // Generate and execute the filter SQL for this branch
        let branchData;
        try {
            const queryText = so.createSQL_DecisionPointBranch(tableName, branch.conditions);
            branchData = await so.sqlQuery(queryText, [sourceNode]);
        } catch (err) {
            console.error(err);
            throw new Error(`[Node Execution Error] Failed to evaluate branch "${branchLabel}":\n\n${err.message}`);
        }

        if (routingMode === 'route') {
            // Route mode: first branch with matching rows wins, gets ALL data
            const isActive = !firstActiveFound && branchData.length > 0;
            if (isActive) {
                firstActiveFound = true;
            }
            branchResults[branchLabel] = {
                active: isActive,
                handleId: `branch-${i}`,
                data: isActive ? allData : [],
                headers: getHeaders(isActive ? allData : [])
            };
        } else {
            // Split mode: matching rows go to this branch (first-match-wins per row)
            const matchedRows = [];
            for (const row of branchData) {
                const rowKey = JSON.stringify(row);
                if (!assignedRowKeys.has(rowKey)) {
                    assignedRowKeys.add(rowKey);
                    matchedRows.push(row);
                }
            }
            branchResults[branchLabel] = {
                active: matchedRows.length > 0,
                handleId: `branch-${i}`,
                data: matchedRows,
                headers: getHeaders(matchedRows)
            };
        }
    }

    // Default branch
    const defaultLabel = defaultBranch || 'Default';
    if (routingMode === 'route') {
        branchResults[defaultLabel] = {
            active: !firstActiveFound,
            handleId: 'branch-default',
            data: !firstActiveFound ? allData : [],
            headers: getHeaders(!firstActiveFound ? allData : [])
        };
    } else {
        // Split mode: unclaimed rows go to default
        const defaultRows = allData.filter(row => !assignedRowKeys.has(JSON.stringify(row)));
        branchResults[defaultLabel] = {
            active: defaultRows.length > 0,
            handleId: 'branch-default',
            data: defaultRows,
            headers: getHeaders(defaultRows)
        };
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: allData,
        headers: getHeaders(allData),
        branchResults
    };
}

module.exports = {
    executeNode
};