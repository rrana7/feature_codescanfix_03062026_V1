// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');

// Import interface to read from DB
const { readDataFlow } = require('../interfaces/MongoDB_Interface_Projects.js');

// Import custom code library to sort sub-flows
const { topologicalSort } = require('./graphFunctions.js');

// Import module for env var management
const { lookupEnvVarsForNode } = require('./manageEnvVars.js');


/**
 * Normalizes nodes into SQL-based JSON array format, excluding null/NA values.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Array} nodes - Array of nodes to process.
 * @param {Array} edges - Array of edges connecting the nodes.
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @param {string} execEngine - SQL execution engine to use (e.g., 'sqlite' or 'alasql').
 * @returns {Array} - Array of normalized node objects.
 */
async function normalizeNodes(projectName, projectVersion, nodes, edges, envVars = {}, execEngine = 'alasql') {
    // Get SQL operations module
    const so = getSqlOperationsModule(execEngine);

    // Initialize array for normalized nodes
    const normalizedNodes = [];

    // Loop through nodes
    for (const node of nodes) {
        // Bind environment variable
        lookupEnvVarsForNode(node, envVars);

        // Only add non-null values to object
        const addIfExists = (obj, key, value) => {
            if (value != null && value !== '' && value !== 'N/A') {
                obj[key] = value;
            }
            return obj;
        };

        // Base object
        let normalizedNode = {
            dataframe: node.props.alias,
            nodeId: node.id,
            nodeType: node.type,
            executionEngine: execEngine
        };

        switch (node.type) {
            case 'input-file': {
                addIfExists(normalizedNode, 'fileSource', node.props.fileSource);
                if (node.props.fileSource === 's3') {
                    const s3Path = 's3://' + path.posix.join(
                        node.props.s3BucketName,
                        node.props.s3FilePath
                    );
                    addIfExists(normalizedNode, 'filePath', s3Path);
                    addIfExists(normalizedNode, 'crossAccountRoleArn', node.props.crossAccountRoleArn);
                } else {
                    addIfExists(normalizedNode, 'filePath', node.props.fileName);
                }
                addIfExists(normalizedNode, 'fileType', node.props.fileType);
                addIfExists(normalizedNode, 'excelSheetName', node.props.excelSheetName);
                addIfExists(normalizedNode, 'fileDelimiter', node.props.fileDelimiter);
                addIfExists(normalizedNode, 'fileHasHeaders', node.props.fileHasHeaders);
                break;
            }

            case 'input-database': {
                addIfExists(normalizedNode, 'databaseType', node.props.client);
                addIfExists(normalizedNode, 'databaseName', node.props.database);
                addIfExists(normalizedNode, 'databaseTable', node.props.table);
                addIfExists(normalizedNode, 'workgroup', node.props.workgroup);
                addIfExists(normalizedNode, 'crossAccountRoleArn', node.props.crossAccountRoleArn);

                // Cleanup SQL formatting
                const queryText = (node.props.queryText || '')
                    .replace(/[\r\n\t]+/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();
            
                addIfExists(normalizedNode, 'queryText', queryText);
                break;
            }

            case 'sql-query':
            case 'decision-table':
            case 'data-filter':
            case 'data-merge':
            case 'data-transform':
            case 'sql-union': {
                normalizedNode.nodeType = 'sql-query';
                
                let queryText;
                try {
                    switch (node.type) {
                        case 'sql-query':
                            queryText = node.props.queryText;
                            break;
                        case 'decision-table':
                            queryText = so.createSQL_DecisionTable(node);
                            break;
                        case 'data-filter':
                            queryText = so.createSQL_DataFilter(node);
                            break;
                        case 'data-merge':
                            queryText = so.createSQL_Merge(node);
                            break;
                        case 'data-transform':
                            queryText = so.createSQL_Transform(
                                node.props.sourceName?.alias,
                                node.props.columnMapping
                            );
                            break;
                        case 'sql-union': {
                            // Build UNION query from connected input nodes
                            const unionType = node.props.unionType || 'UNION ALL';
                            const inputEdges = edges.filter(e => e.target === node.id);
                            const inputAliases = inputEdges.map(e => {
                                const sourceNode = nodes.find(n => n.id === e.source);
                                return sourceNode?.props?.alias;
                            }).filter(Boolean);
                            queryText = inputAliases.map(alias => `SELECT * FROM ${alias}`).join(` ${unionType} `);
                            break;
                        }
                    }
                } catch (err) {
                    console.error(`Could not convert ${node.type} node to SQL - ${err}`);
                    queryText = '';
                }

                // Cleanup SQL formatting
                queryText = queryText
                    .replace(/[\r\n\t]+/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();

                addIfExists(normalizedNode, 'queryText', queryText);
                break;
            }

            case 'invoke-service': {
                const serviceType = node.props.serviceType;

                switch (serviceType) {
                    case 'dataflow': {
                        // Update node type
                        normalizedNode.nodeType = 'dataflow';

                        // Add data flow name and other details
                        addIfExists(normalizedNode, 'dataFlowName', node.props.dataFlowName);
                        addIfExists(normalizedNode, 's3BucketName', node.props.dataFlowS3BucketName);
                        addIfExists(normalizedNode, 's3FilePath', node.props.dataFlowS3FilePath);

                        // Childflow name
                        const childFlowName = node.props.dataFlowName;

                        // Read child data flow from DB
                        const childFlowDoc = await readDataFlow(projectName, projectVersion, childFlowName);
                        
                        // Confirm the child data flow exists
                        if (!childFlowDoc || !childFlowDoc.data || !childFlowDoc.data.flow) {
                            throw new Error(`[Node Execution Error] Failed to invoke service:\n\nThe specified child data flow not found`);
                        }

                        // Parse the child data flow and extract nodes/edges
                        const childFlowData = JSON.parse(childFlowDoc.data.flow);
                        const sortedNodes = topologicalSort(childFlowData);
                        const childEdges = childFlowData.edges;
                        const childEnvVars = childFlowDoc.data.envVars || {};

                        // Recursively normalize child flow nodes and add them to our array
                        const childNormalizedNodes = await normalizeNodes(projectName, projectVersion, sortedNodes, childEdges, childEnvVars, execEngine);
                        addIfExists(normalizedNode, 'childNodes', childNormalizedNodes.map((n) => { n.parentFlow = childFlowName; return n; }));

                        break;
                    }
                    case 'function': {
                        // Update node type
                        normalizedNode.nodeType = 'function';
                        
                        // Add name of function being invoked
                        addIfExists(normalizedNode, 'functionName', node.props.functionName);
                        addIfExists(normalizedNode, 'projectName', projectName);

                        
                        // Get list of connected node ids
                        const inboundNodeIds = new Set(edges
                            .filter((x) => x.target === node.id)
                            .map((x) => x.source));
                        
                        // Get list of connect node names
                        const inboundNodeNames = nodes
                            .filter((x) => inboundNodeIds.has(x.id) && x.props.alias)
                            .map((x) => x.props.alias);

                        // Source and target data frames
                        addIfExists(normalizedNode, 'srcDataframes', inboundNodeNames);
                        addIfExists(normalizedNode, 'trgDataframes', [node.props.alias]);
                        break;
                    }
                    default: {
                        // Update node type
                        normalizedNode.nodeType = 'api';

                        // Add endpoint and other details
                        addIfExists(normalizedNode, 'endpoint', node.props.endpoint);
                        addIfExists(normalizedNode, 'requestType', node.props.requestType);
                        addIfExists(normalizedNode, 'requestBody', node.props.requestBody);
                        addIfExists(normalizedNode, 'contentType', node.props.contentType);
                        addIfExists(normalizedNode, 'responsePath', node.props.responsePath);
                        break;
                    }
                }
                break;
            }

            case 'data-purge': {
                addIfExists(normalizedNode, 'trgDataframe', node.props.targetNode?.alias);
                break;
            }

            case 'replicate-file': {
                addIfExists(normalizedNode, 'srcS3BucketName', node.props.sourceS3BucketName);
                addIfExists(normalizedNode, 'srcS3FilePath', node.props.sourceS3FilePath);
                addIfExists(normalizedNode, 'trgS3BucketName', node.props.targetS3BucketName);
                addIfExists(normalizedNode, 'trgS3FilePath', node.props.targetS3FilePath);
                addIfExists(normalizedNode, 'crossAccountRoleArn', node.props.crossAccountRoleArn);
                break;
            }

            case 'output-file': {
                addIfExists(normalizedNode, 'srcDataframe', node.props.sourceName?.alias);
                addIfExists(normalizedNode, 'fileTarget', node.props.fileTarget);
                if (node.props.fileTarget === 's3') {
                    const s3Path = 's3://' + path.posix.join(
                        node.props.s3BucketName,
                        node.props.s3FilePath
                    );
                    addIfExists(normalizedNode, 'filePath', s3Path);
                    addIfExists(normalizedNode, 'crossAccountRoleArn', node.props.crossAccountRoleArn);
                }
                addIfExists(normalizedNode, 'fileType', node.props.fileType);
                addIfExists(normalizedNode, 'fileName', node.props.fileName);
                addIfExists(normalizedNode, 'fileDelimiter', node.props.fileDelimiter);
                addIfExists(normalizedNode, 'excelSheetName', node.props.excelSheetName);
                addIfExists(normalizedNode, 'partitionKey', node.props.partitionKey);
                addIfExists(normalizedNode, 'secondaryPartitionKeys', node.props.secondaryPartitionKeys);
                break;
            }

            case 'output-database': {
                addIfExists(normalizedNode, 'srcDataframe', node.props.sourceName?.alias);
                addIfExists(normalizedNode, 'databaseType', node.props.client);
                addIfExists(normalizedNode, 'databaseName', node.props.database || node.props.connection);                
                addIfExists(normalizedNode, 'databaseTable', node.props.targetTable);
                addIfExists(normalizedNode, 'truncate', node.props.truncate);
                addIfExists(normalizedNode, 'workgroup', node.props.workgroup);

                break;
            }
        }

        normalizedNodes.push(normalizedNode);
    }

    return normalizedNodes;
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

module.exports = {
    normalizeNodes   
};