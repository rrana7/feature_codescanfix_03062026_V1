// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';
const moment = require('moment');

/**
 * Sanitizes a string to be used as a node alias
 * Converts to lowercase, replaces spaces with underscores,
 * and removes any characters that don't match a-z0-9_
 * @param {string} name The name to sanitize
 * @returns {string} Sanitized name
 */
function sanitizeNodeName(name) {
    if (!name) return '';
    return name
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9_]/g, '');
}

/**
 * Main function to convert legacy JSON data to Vue Flow format
 * @param {Object} jsonData Array containing dataModel, ruleData, and scenarioData
 * @returns {Object} Object containing flowData and inputData
 */
function legacy2json(jsonData) {
    const flowData = {
        id: 0,
        flow: {
            nodes: [],
            edges: [],
            position: [0, 0],
            zoom: 1,
            viewport: { x: 0, y: 0, zoom: 1 }
        }
    };

    let scenarioData = null;
    if (jsonData[2] && jsonData[2].length > 0) {
        const firstScenario = jsonData[2][0];
        if (firstScenario.events) {
            scenarioData = firstScenario.events.reduce((acc, event) => {
                if (event.name && event.name[0] && event.ruledata) {
                    acc[event.name[0]] = event.ruledata.reduce((data, rule) => {
                        if (rule.entity && rule.attribute) {
                            data[`[${rule.entity}.${rule.attribute}]`] = castValue(rule.data, rule.datatype);
                        }
                        return data;
                    }, {});
                }
                return acc;
            }, {});
        }
    }

    const dataModels = createDataModel(jsonData[0]);
    const ruleData = jsonData[1] || [];
    let inputData = null;
    
    if (ruleData.length > 0) {
        const nodeData = klcRules2Nodes(ruleData[0], dataModels, scenarioData);
        flowData.id = nodeData.length;
        flowData.flow.nodes = nodeData;
        const edgeData = createEdgesFromNodes(nodeData);
        flowData.flow.edges = edgeData;

        const inputNode = nodeData.find(node => node.type === 'input-file');
        if (inputNode && scenarioData) {
            inputData = {
                nodeId: inputNode.id,
                fileName: inputNode.data.props.fileName ? inputNode.data.props.fileName : "",
                fileData: scenarioData[ruleData[0].eventname] || {}
            };
        }
    }

    return {
        flowData,
        inputData
    };
}

/**
 * Casts a value to the specified data type.
 * For string types, removes surrounding single quotes if present.
 *
 * @param {*} value - The value to be casted.
 * @param {string} dataType - The target data type (numeric, string, date, boolean).
 * @returns {*} - The casted value.
 */
function castValue(value, dataType) {
    if (value === undefined || value === null || value === '') {
        switch (dataType) {
            case 'numeric':
                return 0;
            case 'string':
                return '';
            case 'date':
                return '';
            case 'boolean':
                return false;
            default:
                return value;
        }
    }

    switch (dataType) {
        case 'numeric':
            return Number(value);
        case 'string': {
            // Remove surrounding single quotes if present
            const strValue = String(value);
            return strValue.startsWith("'") && strValue.endsWith("'") 
                ? strValue.slice(1, -1) 
                : strValue;
        }
        case 'date':
            return moment(value).format('MM/DD/YYYY');
        case 'boolean':
            return Boolean(value);
        default:
            return value;
    }
}

/**
 * Creates data models from JSON input
 * @param {Object} dataModelJson Data model definition
 * @returns {Object} Object containing full and input-only data models
 */
function createDataModel(dataModelJson) {
    const inputModel = [];
    const fullModel = [];
    
    dataModelJson.forEach(domain => {
        domain.entities.forEach(entity => {
            entity.attributes.forEach(attr => {
                const modelAttribute = {
                    name: `[${entity.name}.${attr.attribute}]`,
                    value: {
                        entity: entity.name,
                        attribute: attr.attribute,
                        dataType: attr.datatype
                    }
                };
                
                // Add to full model
                fullModel.push(modelAttribute);
                
                // Add to input model if it's an input entity
                if (entity.input) {
                    inputModel.push(modelAttribute);
                }
            });
        });
    });
    
    return {
        inputModel,
        fullModel
    };
}

/**
 * Updates data model attributes with new attributes from previous node
 * @param {Array} currentDataModel Current data model attributes
 * @param {Object} previousNode Previous node in the flow
 * @returns {Array} Updated data model attributes
 */
function updateDataModelAttributes(currentDataModel, previousNode) {
    if (!previousNode || !previousNode.type === 'decision-table') {
        return currentDataModel;
    }

    if (previousNode.data?.props?.decisionTable?.actions) {
        previousNode.data.props.decisionTable.actions.forEach(action => {
            const newAttr = {
                name: `[${action.entity}.${action.attribute}]`,
                value: {
                    entity: action.entity,
                    attribute: action.attribute,
                    dataType: action.dataType
                }
            };
            if (!currentDataModel.some(existing => existing.name === newAttr.name)) {
                currentDataModel.push(newAttr);
            }
        });
    }

    return currentDataModel;
}

/**
 * Creates an input file node
 * @param {number} nodeNumber Node number for ID generation
 * @returns {Object} Input file node object
 */
function createInputFileNode(nodeNumber) {
    return {
        id: `dndnode_${nodeNumber}`,
        type: 'input-file',
        initialized: false,
        position: { x: 0, y: 0 },
        data: {
            label: `dndnode_${nodeNumber}`,
            toolbarPosition: 'top',
            height: 125,
            width: 125,
            props: {
                name: null,
                alias: 'input_data',
                description: '',
                dataBackbone: null,
                fileType: 'json',
                fileDelimiter: null,
                fileHasHeaders: null,
                fileSource: 'local',
                fileName: null,
                fileData: null,
                s3Credentials: null,
                s3BucketName: null,
                s3FilePath: null,
                fileRowLimit: null,
                validated: false
            },
            inputNodes: []
        }
    };
}

/**
 * Creates a process node
 * @param {number} nodeNumber Node number for ID generation
 * @param {Object} process Process data
 * @param {number} numDecisionTables Number of decision tables in process
 * @returns {Object} Process node object
 */
function createProcessNode(nodeNumber, process, numDecisionTables) {
    return {
        id: `dndnode_${nodeNumber}`,
        type: 'process',
        initialized: false,
        position: { x: 0, y: 0 },
        data: {
            label: `dndnode_${nodeNumber}`,
            toolbarPosition: 'top',
            height: 300,
            width: Math.max(200, numDecisionTables * 200) + 25,
            props: {
                name: null,
                alias: sanitizeNodeName(process.name),
                description: process.comments || '',
                validated: true
            }
        }
    };
}

/**
 * Creates a decision table node
 * @param {number} nodeNumber Node number for ID generation
 * @param {Object} rule Rule data
 * @param {Object} previousNode Previous node reference
 * @param {string} processId Parent process ID
 * @param {Array} dataModel Current data model attributes
 * @param {Array} fullModel Complete data model for type lookups
 * @returns {Object} Decision table node object
 */
function createDecisionTableNode(nodeNumber, rule, previousNode, processId, dataModel, fullModel) {
    // Helper function to find data type for an entity/attribute pair
    const findDataType = (entity, attribute) => {
        const modelAttribute = fullModel.find(item => 
            item.value.entity === entity && 
            item.value.attribute === attribute
        );
        return modelAttribute?.value?.dataType || 'string';
    };

    return {
        id: `dndnode_${nodeNumber}`,
        type: 'decision-table',
        initialized: false,
        position: { x: 0, y: 0 },
        data: {
            label: `dndnode_${nodeNumber}`,
            toolbarPosition: 'top',
            height: 125,
            width: 125,
            props: {
                name: null,
                alias: sanitizeNodeName(rule.name),
                description: rule.comments || '',
                processId: processId,
                sourceName: {
                    id: previousNode.id,
                    alias: previousNode.alias,
                    type: previousNode.type
                },
                decisionTable: {
                    name: rule.name,
                    conditions: rule.conditions.map(cond => ({
                        entity: cond.condition.split('.')[0].replace('[', ''),
                        attribute: cond.condition.split('.')[1].replace(']', '')
                    })),
                    actions: rule.actions.map(act => {
                        const entity = act.action.split('.')[0].replace('[', '');
                        const attribute = act.action.split('.')[1].replace(']', '');
                        return {
                            entity,
                            attribute,
                            dataType: findDataType(entity, attribute),
                            newAttribute: true
                        };
                    }),
                    rules: rule.rules.map(r => ({
                        name: r.name,
                        conditions: r.conditions.map(c => ({
                            operator: c.operator,
                            value: c.value
                        })),
                        actions: r.actions.map(a => ({
                            operator: a.actionoperator,
                            value: a.value
                        })),
                        comments: r.comments
                    }))
                },
                dataModelAttributes: dataModel,
                validated: true
            },
            inputNodes: [{
                title: previousNode.alias,
                value: {
                    id: previousNode.id,
                    alias: previousNode.alias,
                    type: previousNode.type
                }
            }]
        },
        parentNode: processId,
        extent: 'parent'
    };
}

/**
 * Creates an output file node
 * @param {number} nodeNumber Node number for ID generation
 * @param {Object} previousNode Previous node reference
 * @returns {Object} Output file node object
 */
function createOutputFileNode(nodeNumber, previousNode) {
    return {
        id: `dndnode_${nodeNumber}`,
        type: 'output-file',
        initialized: false,
        position: { x: 0, y: 0 },
        data: {
            label: `dndnode_${nodeNumber}`,
            toolbarPosition: 'top',
            height: 125,
            width: 125,
            props: {
                name: null,
                alias: 'output_data',
                description: '',
                dataBackbone: null,
                sourceName: {
                    id: previousNode.id,
                    alias: previousNode.alias,
                    type: previousNode.type
                },
                fileType: 'csv',
                fileDelimiter: null,
                fileTarget: 'local',
                fileName: 'output-file.csv',
                s3Credentials: null,
                s3BucketName: null,
                s3FilePath: null,
                validated: true
            },
            inputNodes: [{
                title: previousNode.alias,
                value: {
                    id: previousNode.id,
                    alias: previousNode.alias,
                    type: previousNode.type
                }
            }]
        }
    };
}

/**
 * Creates nodes from rule definitions
 * @param {Object} jsonData Rule definitions
 * @param {Object} dataModels Object containing input and full data models
 * @param {Object} scenarioData Scenario data by event name
 * @returns {Array} Array of nodes
 */
function klcRules2Nodes(jsonData, dataModels, scenarioData) {
    const nodes = [];
    const processNodes = [];
    let nodeCounter = 1;

    const inputFileNode = createInputFileNode(nodeCounter++);
    
    if (scenarioData) {
        inputFileNode.data.props.fileName = "input-data.json";
        inputFileNode.data.props.fileData = {
            name: "input-data.json",
            type: "text/plain;charset=utf-8"
        };
        inputFileNode.data.props.validated = true;
    }
    
    nodes.push(inputFileNode);

    jsonData.process.forEach(process => {
        const processNodeId = `dndnode_${nodeCounter++}`;
        const numDecisionTables = process.ruledata ? process.ruledata.length : 0;

        const processNode = createProcessNode(nodeCounter - 1, process, numDecisionTables);
        processNodes.push(processNode);

        if (process.ruledata) {
            let currentDataModel = dataModels.inputModel;

            process.ruledata.forEach(rule => {                
                const previousNode = nodes[nodes.length - 1];
                currentDataModel = updateDataModelAttributes(currentDataModel, previousNode);
                const dtNode = createDecisionTableNode(nodeCounter++, rule, previousNode, processNodeId, currentDataModel, dataModels.fullModel);
                nodes.push(dtNode);
            });
        }
    });

    if (nodes.length > 0) {
        const lastDtNode = [...nodes].reverse().find(node => node.type === 'decision-table');
        if (lastDtNode) {
            const outputNode = createOutputFileNode(nodeCounter++, {
                id: lastDtNode.id,
                alias: lastDtNode.data.props.alias,
                type: lastDtNode.type
            });
            nodes.push(outputNode);
        }
    }

    // Add the process nodes to the master node list
    for (const processNode of processNodes) {
        nodes.push(processNode);
    }

    return nodes;
}

/**
 * Creates edges between nodes based on inputNodes
 * @param {Array} nodes Array of nodes
 * @returns {Array} Array of edges
 */
function createEdgesFromNodes(nodes) {
    const edges = [];

    nodes.forEach(node => {
        if (!node.data.inputNodes || node.data.inputNodes.length === 0) {
            return;
        }

        node.data.inputNodes.forEach(inputNode => {
            const sourceNodeId = inputNode.value.id;
            const targetNodeId = node.id;

            edges.push({
                id: `vueflow__edge-${sourceNodeId}-${targetNodeId}`,
                type: 'default',
                source: sourceNodeId,
                target: targetNodeId,
                sourceHandle: null,
                targetHandle: null,
                data: {},
                label: ''
            });
        });
    });

    return edges;
}

module.exports = {
    legacy2json
};
