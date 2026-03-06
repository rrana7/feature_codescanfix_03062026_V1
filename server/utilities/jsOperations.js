// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const moment = require('moment');
moment.suppressDeprecationWarnings = true;

// General functions that require the Data object as a parameter
const GenFunctionsThatRequireDataObj = ['ClearEntity', 'ClearEntities'];

// Compound functions that require the Data object as a parameter
const GenCompoundFunctionsThatRequireDataObj = ['ADDTO(', 'UPDATETO(', 'UPDATETOIF(', 'DELETEFROM(', 'DELETEFROMIF(', 'SUM(', 'SUMIF(', 'COUNT(', 'COUNTIF(', 'SELECT(', 'SELECTIF(', 'COPYFROMTO(', 'APPENDFROMTO(', 'MERGEFROMTO(', 'SORTANDRANK('];

// General functions that require a prefix in the generated JavaScript code
const GenFunctionsThatRequirePrefix = ['contains', 'isInList', 'listInList', 'cashFlowsEngine', 'round'];

// Project-specific functions that require the Data object as a parameter
const GenProjectSpecificFunctionsThatRequireDataObj = ['GenerateActivities', 'GenerateJournals', 'GeneratePostings', 'LoadKeyDriverChars', 'SetStateAverageRateInfo', 'LookupMatrixValue'];

// Activity entity names used in the generated JavaScript code
const ActivityEntities = ['Activity Current', 'Activity Forward', 'Activity Reverse', 'Cost Basis Activity', 'Cost Basis Activity Reverse'];

// Path to the reference code directory for importing utility modules
const refCodePath = './UtilitiesAndData';

// Import libraries used by generated code
const finance = require('../libraries/finance.min.js');
const XDate = require('../libraries/xdate.min.js');
var gef = require('../libraries/Gen_Event_CoreFunctions.js');
var gepsf = require('../libraries/Gen_Event_ProjectSpecificFunctions.js');


/**
 * Evaluates the JavaScript code and calls the processEvent function.
 *
 * @param {string} jsCode - The JavaScript code to evaluate.
 * @param {Object} Data - The data object to pass as input to the processEvent function.
 * @returns {Object} - An object containing the updated dataObj and fatalError array.
 */
function evaluateJS(jsCode, Data) {
    // Track end event and process flags
    let endEvent = false;
    let endProcess = false;

    // Array to track if an error occurred
    const fatalErrorArray = [false];

    // Object to store execution log
    const execLog = {};

    // Evaluate the JavaScript code
    eval(jsCode);

    // Return the updated dataObj and fatalError array
    return {
        dataObj: Data,
        fatalError: fatalErrorArray,
        execLog,
        endEvent,
        endProcess
    };
}

/**
 * Creates a data model object based on the decision table node and source data.
 *
 * @param {Object} node - The decision table node object.
 * @param {Array} sourceData - An array of source data rows.
 * @returns {Object} - The created data model object.
 */
function createDataModel(node, sourceData) {
    // Compile the data model attributes
    const dataModelAttributes = node.props.dataModelAttributes || [];
    
    // Compile additional attributes from actions if applicable
    const decisionTableActions = (node.props.decisionTable || {}).actions || [];
    for (const action of decisionTableActions) {
        if (action.newAttribute) {
            dataModelAttributes.push({
                name: `[${action.entity}.${action.attribute}]`,
                value: action
            });
        }
    }
    
    // Initialize data model object
    const dataModel = {};

    // Iterate over each data model attribute
    for (const attributeObj of dataModelAttributes) {
        const { entity, attribute } = attributeObj.value;

        // Initialize the entity in the data model if it doesn't exist
        if (!dataModel[entity]) {
            dataModel[entity] = {
                P: {}
            };
        }

        let dataType = attributeObj.value.dataType || '';
        let precision = null;

        // Iterate over each row in the data
        if (!dataType) {
            for (const row of sourceData) {
                if (Object.prototype.hasOwnProperty.call(row, attribute)) {
                    let currDataType = '';
                    let currPrecision = null;
                    const value = row[attribute];

                    // If the value is not null or blank
                    if (value !== null && value !== '') {
                        // Remove commas from the value
                        const cleanedValue = value.toString().replace(/,/g, '');

                        // Determine the data type based on the value
                        if (!isNaN(cleanedValue)) {
                            currDataType = 'numeric';
                            const decimalParts = cleanedValue.split('.');
                            if (decimalParts.length === 2) {
                                currPrecision = Math.max(precision || 0, decimalParts[1].length);
                            }
                        } else if (cleanedValue.toLowerCase() === 'true' || cleanedValue.toLowerCase() === 'false') {
                            currDataType = 'boolean';
                        } else if (isNaN(Date.parse(cleanedValue))) {
                            currDataType = 'string';
                        } else {
                            currDataType = 'date';
                        }
                    }

                    // Update the master data type
                    if (dataType) {
                        if (dataType !== currDataType) {
                            dataType = 'string';
                        }
                    } else {
                        dataType = currDataType;
                    }

                    // Update the master precision
                    if (dataType === 'numeric') {
                        if (precision) {
                            precision = Math.max(precision, currPrecision);
                        } else {
                            precision = currPrecision;
                        }
                    }
                }
            }
        }

        // Default the data type if still blank
        if (!dataType) {
            dataType = 'string';
        }

        // Update the data model with the attribute details
        dataModel[entity]['P'][attribute] = {
            entity,
            attribute,
            dataType,
            precision: dataType === 'numeric' ? precision : null
        };
    }

    return dataModel;
}

/**
 * Generates JavaScript code for a decision table node in a data flow.
 *
 * @param {string} eventName - The name of the event.
 * @param {string} processName - The name of the process or app.
 * @param {Object} node - The decision table node object.
 * @param {Object} dataModel - The data model object.
 * @param {boolean} [includeHeaders=false] - Flag to include module imports in the generated code.
 * @returns {string} - The generated JavaScript code for the decision table.
 */
function createJS_DecisionTable(eventName, processName, node, dataModel, includeHeaders = false) {
    // Sanitize event and APP names to remove spaces and special chars
    eventName = sanitizeName(eventName);
    processName = sanitizeName(processName);
    
    // Compile node props comprising a decision table
    const decisionTable = {
        name: node.props.alias || node.id,
        description: node.props.description,
        ruleGroup: node.props.decisionTable
    };

    // Initialize JavaScript code variable
    let jsCode = '';

    // Generate module imports if includeHeaders is true
    if (includeHeaders) {
        jsCode += genModuleImports(refCodePath);
    }

    // Generate rule group code
    const { name, code } = genRuleGroupCode(eventName, 'MyProcess', decisionTable, dataModel);
    jsCode += genFunctionInvoke(name, code);

    return jsCode;
}

function createJS_Precondition(eventName, node, includeHeaders = false) {
    // Sanitize event and APP names to remove spaces and special chars
    eventName = sanitizeName(eventName);

    
    // Compile node props comprising a pre condition
    const preCondition = { 
        name: node.props.alias,
        condition: {
            attribute: node.props.attribute,
            operator: node.props.operator,
            expression: node.props.expression
        }
    };

    // Initialize JavaScript code variable
    let jsCode = '';

    // Generate module imports if includeHeaders is true
    if (includeHeaders) {
        jsCode += genModuleImports(refCodePath);
    }

    // Generate precondition code
    const { name, code } = genPreConditionCode(eventName, preCondition);
    jsCode += genFunctionInvoke(name, code);

    return jsCode;
}

/**
 * Creates a Data Object array based on the data model and source data.
 *
 * @param {Object} dataModel - The data model object.
 * @param {Array} sourceData - An array of source data rows.
 * @returns {Array} - The created Data Object array.
 */
function createDataObjects(dataModel, sourceData) {
    const dataObjectArray = [];

    // Iterate over each row in the source data
    for (const row of sourceData) {
        const dataObject = {};

        // Iterate over each entity in the data model
        for (const entity in dataModel) {
            if (Object.prototype.hasOwnProperty.call(dataModel, entity)) {
                dataObject[entity] = { P: {} };

                // Iterate over each attribute in the entity
                for (const attribute in dataModel[entity]['P']) {
                    if (Object.prototype.hasOwnProperty.call(dataModel[entity]['P'], attribute)) {
                        const attributeDetails = dataModel[entity]['P'][attribute];
                        const value = getRowValue(row, entity, attribute);

                        // Cast the value based on the data type
                        const castedValue = castValue(value, attributeDetails.dataType);

                        // Create the attribute object in the Data Object
                        dataObject[entity]['P'][attribute] = {
                            Value: castedValue,
                            'Data Type': attributeDetails.dataType,
                            Dirty: false
                        };
                    }
                }
            }
        }

        dataObjectArray.push(dataObject);
    }

    return dataObjectArray;
}

/**
 * Creates a flat object from the given data object.
 *
 * @param {Object} dataObj - The data object containing entities and attributes.
 * @returns {Object} - A flat object with attribute names as keys and their values.
 */
function createOutputRow(dataObj) {
    const row = {};

    // Iterate over each entity in the data object
    for (const entity in dataObj) {
        if (Object.prototype.hasOwnProperty.call(dataObj, entity)) {
            const attributes = dataObj[entity]['P'];

            // Iterate over each attribute in the entity
            for (const attribute in attributes) {
                if (Object.prototype.hasOwnProperty.call(attributes, attribute)) {
                    const value = attributes[attribute]['Value'];

                    // Add the attribute and its value to the row object
                    row[`${entity}.${attribute}`] = value;
                }
            }
        }
    }

    return row;
}

/**
 * Sanitizes a name by removing all non-alphanumeric characters.
 *
 * @param {string} name - The name to be sanitized.
 * @returns {string} The sanitized name containing only alphanumeric characters.
 */
function sanitizeName(name) {
    // Remove all non-alphanumeric characters using a regular expression
    const sanitizedName = name.replace(/[^a-z0-9]+/gi, '');
    
    return sanitizedName;
}

/**
 * Retrieves the value of a specific attribute from a row object.
 *
 * @param {Object} row - The row object containing the data.
 * @param {string} entity - The entity name.
 * @param {string} attribute - The attribute name.
 * @returns {*} - The value of the attribute, or undefined if not found.
 */
function getRowValue(row, entity, attribute) {
    const keys = [
        `[${entity}.${attribute}]`,
        `${entity}.${attribute}`,
        attribute
    ];
  
    for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(row, key)) {
            return row[key];
        }
    }
  
    return undefined;
}

/**
 * Casts a value to the specified data type.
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
        case 'string':
            return String(value);
        case 'date':
            return moment(value).format('MM/DD/YYYY');
        case 'boolean':
            return Boolean(value);
        default:
            return value;
    }
}

/**
 * Generates the module import statements for a JavaScript file.
 *
 * @param {string} refCodePath - The path to the reference code directory.
 * @returns {string} - The generated module import statements.
 */
function genModuleImports(refCodePath) {
    let imports = '';

    // Add 'use strict' directive
    imports += `"use strict";\n\n`;

    // Import XDate module
    imports += `const XDate = require("${refCodePath}/xdate.min.js");\n`;

    // Import finance module
    imports += `const finance = require("${refCodePath}/finance.min.js");\n`;

    // Import Gen_Event_CoreFunctions module
    imports += `const gef = require("${refCodePath}/Gen_Event_CoreFunctions.js");\n`;

    // Import Gen_Event_ProjectSpecificFunctions module
    imports += `const gepsf = require("${refCodePath}/Gen_Event_ProjectSpecificFunctions.js");\n`;

    // Add an empty line for readability
    imports += `\n`;

    return imports;
}

/**
 * Generates the code for an event based on the provided project name, project version, event name, event description, nodes, and edges.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} eventName - The name of the event.
 * @param {string} eventDescription - The description of the event.
 * @param {Array} nodes - An array of node objects representing processes, decision tables, and pre-conditions.
 * @param {Array} edges - An array of edge objects representing the connections between nodes.
 * @returns {string} - The generated code for the event.
 */
function genEventCode(projectName, projectVersion, eventName, eventDescription, nodes, edges) {
    const eventJson = buildEventJson(eventName, eventDescription, nodes, edges);
    const currentDate = new Date().toISOString();

    let code = '';
    
    code += `// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.\n`;
    code += `// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.\n\n`;
    code += `// Project Name: ${projectName}, Project Version: ${projectVersion}, Generated on: ${currentDate}\n\n`;

    code += `/**\n`;
    code += ` * Name: ${eventName}\n`;
    code += ` * Description: ${eventDescription.replace(/\n/g, '')}\n`;
    code += ` */\n`;
    code += `function ${eventJson.name}(Data, fatalErrorArray, execLog) {\n`;
    code += `    let fatalError = fatalErrorArray[0];\n`;
    code += `    let endEvent = false;\n`;
    code += `    let endProcess = false;\n\n`;

    // Create function invocations
    for (const process of eventJson.processes) {
        // const { name, code } = genPreConditionCode(eventName, preCondition);
        code += `    if (!endEvent && !fatalError) { Process_${process.name}(); }\n`;
    }

    // Create process functions
    for (const process of eventJson.processes) {
        const processCode = genProcessCode(eventJson.name, process, {}, false, false, 1);
        code += `\n`;
        code += processCode.code;
    }

    code += `\n`;
    code += `   return !endEvent;\n`;
    code += `};\n\n`;

    code += `module.exports = { ${eventJson.name} };\n`;

    return code;
}

/**
 * Builds a JSON object representing an event with processes, rule groups, and pre-conditions.
 *
 * @param {string} eventName - The name of the event.
 * @param {string} eventDescription - The description of the event.
 * @param {Array} nodes - An array of node objects representing processes, decision tables, and pre-conditions.
 * @param {Array} edges - An array of edge objects representing the connections between nodes.
 * @returns {Object} - The JSON object representing the event with processes, rule groups, and pre-conditions.
 */
function buildEventJson(eventName, eventDescription, nodes, edges) {
    const event = {
        name: sanitizeName(eventName),
        description: eventDescription || '',
        processes: []
    };

    const processMap = new Map();

    // Process nodes and create process objects
    for (const node of nodes) {
        if (node.type === 'process') {
            const process = {
                name: sanitizeName(node.props.alias),
                description: node.props.description || '',
                ruleGroups: [],
                preConditions: []
            };
            processMap.set(node.id, process);
            event.processes.push(process);

        } else if (node.type === 'decision-table') {
            const processId = node.props.processId;
            const process = processMap.get(processId);
            if (process) {
                const ruleGroup = {
                    name: sanitizeName(node.props.alias),
                    description: node.props.description || '',
                    ruleGroup: node.props.decisionTable
                };
                process.ruleGroups.push(ruleGroup);
            }
        }
    }

    // Process pre-condition nodes and associate them with processes
    for (const node of nodes) {
        if (node.type === 'pre-condition') {
            const processId = findProcessIdForPrecondition(node.id, edges, nodes);
            const process = processMap.get(processId);
            if (process) {
                const precondition = {
                    name: sanitizeName(node.props.alias),
                    description: node.props.description || '',
                    condition: {
                        attribute: node.props.attribute,
                        operator: node.props.operator,
                        expression: node.props.expression
                    }
                };
                process.preConditions.push(precondition);
            }
        }
    }

    return event;
}

/**
 * Finds the process ID associated with a pre-condition node by traversing the edges and nodes.
 *
 * @param {string} preconditionId - The ID of the pre-condition node.
 * @param {Array} edges - An array of edge objects representing the connections between nodes.
 * @param {Array} nodes - An array of node objects representing processes, decision tables, and pre-conditions.
 * @returns {string|null} - The process ID associated with the pre-condition node, or null if not found.
 */
function findProcessIdForPrecondition(preconditionId, edges, nodes) {
    for (const edge of edges) {
        if (edge.source === preconditionId) {
            const targetNode = nodes.find(node => node.id === edge.target);
            if (targetNode) {
                if (targetNode.type === 'decision-table') {
                    // If the target node is a decision table, return its process ID
                    return targetNode.props.processId;
                } else if (targetNode.type === 'pre-condition') {
                    // If the target node is another pre-condition, recursively find its process ID
                    return findProcessIdForPrecondition(targetNode.id, edges, nodes);
                }
            }
        }
    }
    return null;
}
  
/**
 * Generates JavaScript function code for a process.
 *
 * @param {string} eventName - The name of the event.
 * @param {Object} processData - The process data object containing the process name and rule groups.
 * @param {Object} dataModel - The data model object.
 * @param {boolean} [detailedLogging=false] - Flag to enable detailed logging.
 * @param {boolean} [executionLog=false] - Flag to enable execution logging.
 * @param {number} [numTabs=0] - The number of tabs to precede lines with.
 * @returns {string} - The generated JavaScript function code for the process.
 */
function genProcessCode(eventName, processData, dataModel = {}, detailedLogging = false, executionLog = false, numTabs = 0) {
    let code = '';

    // Set number of tabs to precede lines with
    const tabStr = '    '.repeat(numTabs);

    // Sanitize process name
    const processName = processData.name;
    const processDescription = processData.description.replace(/\n/g, '');

    // Append function comments
    code += `${tabStr}/**\n`;
    code += `${tabStr} * Name: ${processName}\n`;
    code += `${tabStr} * Description: ${processDescription}\n`;
    code += `${tabStr} */\n`;

    // Append function name
    const funcName = `Process_${processName}`;
    code += `${tabStr}function ${funcName}() {\n`;

    // Initialize endProcess flag
    code += `${tabStr}    endProcess = false;\n`;

    // Generate code for each pre condition (first loop)
    if (processData.preConditions.length > 0) {
        code += `\n${tabStr}    // Evaluate preconditions before processing rule groups`;
    }
    for (let i = 0; i < processData.preConditions.length; i++) {
        const preCondition = processData.preConditions[i];

        // Append rule group function call
        code += `\n${tabStr}    if (!endProcess) { PreCondition_${preCondition.name}(); }\n`;
    }

    // Generate code for each rule group (first loop)
    code += `\n${tabStr}    // Process rule group logic`;
    for (let i = 0; i < processData.ruleGroups.length; i++) {
        const ruleGroup = processData.ruleGroups[i];

        // Append rule group function call
        code += `\n${tabStr}    if (!endProcess) { RuleGroup_${ruleGroup.name}(); }\n`;
    }

    // Generate code for each pre condition (second loop)
    for (let i = 0; i < processData.preConditions.length; i++) {
        const preCondition = processData.preConditions[i];

        // Add extra new line char
        code += '\n';

        // Generate rule group code
        const pcCode = genPreConditionCode(eventName, preCondition, detailedLogging, executionLog, numTabs + 1);
        code += pcCode.code;
    }

    // Generate code for each rule group (second loop)
    for (let i = 0; i < processData.ruleGroups.length; i++) {
        const ruleGroup = processData.ruleGroups[i];

        // Add extra new line char
        code += '\n';

        // Generate rule group code
        const rgCode = genRuleGroupCode(eventName, processName, ruleGroup, dataModel, detailedLogging, executionLog, numTabs + 1);
        code += rgCode.code;
    }

    // Close process function
    code += `${tabStr}};\n`;

    return { name: funcName, code };
}

/**
 * Generates JavaScript function code for a decision table / rule group.
 *
 * @param {string} eventName - The name of the event.
 * @param {string} processName - The name of the process.
 * @param {Object} decisionTable - The decision table object.
 * @param {Object} dataModel - The data model object.
 * @param {boolean} [detailedLogging=false] - Flag to enable detailed logging.
 * @param {boolean} [executionLog=false] - Flag to enable execution logging.
 * @param {number} [numTabs=0] - The number of tabs to precede lines with.
 * @returns {string} - The generated JavaScript function code.
 */
function genRuleGroupCode(eventName, processName, decisionTable, dataModel = {}, detailedLogging = false, executionLog = false, numTabs = 0) {
    let code = '';

    // Set number of tabs to precede lines with
    const tabStr = '    '.repeat(numTabs);

    // Append Decision Table name and description comments
    code += `${tabStr}/**\n`;
    code += `${tabStr} * Name: ${decisionTable.ruleGroup.name}\n`;
    code += `${tabStr} * Description: ${(decisionTable.description || '').replace(/\n/g, '')}\n`;
    code += `${tabStr} */\n`;

    // Sanitize Rule Group name
    const ruleGroupName = decisionTable.name;

    // Append function name
    const funcName = `RuleGroup_${ruleGroupName}`;
    code += `${tabStr}function ${funcName}() {\n`;

    // Try/Catch rule logic
    code += `${tabStr}    try {\n`;

    // Add logic for each rule
    for (let i = 0; i < decisionTable.ruleGroup.rules.length; i++) {
        const rule = decisionTable.ruleGroup.rules[i];

        // Append Rule comments
        if (rule.name) code += `${tabStr}        // ${rule.name}\n`;
        if (rule.comments) code += `${tabStr}        // ${rule.comments.replace(/\n/g, '')}\n`;

        // Construct condition
        let conditionCode = '';
        let conditionCount = 0;
        for (let j = 0; j < rule.conditions.length; j++) {
            const condition = rule.conditions[j];

            // Prepare condition expression attribute
            const condAttributeRaw = decisionTable.ruleGroup.conditions[j];
            const condAttributeStr = `[${condAttributeRaw.entity}.${condAttributeRaw.attribute}]`;

            if (!condAttributeRaw.entity || !condAttributeRaw.attribute) continue;
            const condAttribute = transformExpression(condAttributeStr, eventName);

            // Prepare condition expression operator
            const condOperator = (condition.operator || '').trim();
            if (!condOperator) continue;

            // Prepare condition expression value
            const condValueStr = condition.value.replace(/\n/g, '');
            const condValue = transformExpression(condValueStr, eventName);

            // Prepare combined condition expression
            const condExpression = getConditionExpression(condAttribute, condOperator, condValue);

            // Append AND logical operator if multiple conditions
            if (conditionCount > 0) {
                conditionCode += ' && ';
            }

            // Append expression
            conditionCode += condExpression;
            conditionCount++;
        }

        // Add indentation
        code += `${tabStr}        `;

        // Append else expression if required
        if (i > 0) {
            code += 'else ';
        }

        // No valid condition expressions?
        if (conditionCount === 0 || !conditionCode) {
            if (i === 0 || i < decisionTable.ruleGroup.rules.length - 1) {
                code += 'if (true) ';
            }
        } else {
            code += `if (${conditionCode}) `;
        }

        // Construct action
        code += `{\n`;

        for (let j = 0; j < rule.actions.length; j++) {
            const action = rule.actions[j];

            // Prepare action expression attribute
            const actionAttributeRaw = decisionTable.ruleGroup.actions[j];
            const actionAttributeStr = `[${actionAttributeRaw.entity}.${actionAttributeRaw.attribute}]`;

            if (!actionAttributeRaw.entity || !actionAttributeRaw.attribute) continue;
            const actionAttribute = transformExpression(actionAttributeStr, eventName);

            // Lookup action expression attribute properties from data model
            const actionAttributeProperties = getDataModelAttribute(dataModel, actionAttributeRaw.entity, actionAttributeRaw.attribute);

            // Prepare action expression operator
            const actionOperator = (action.operator || '').trim();
            if (!actionOperator) continue;

            // Prepare action expression value
            const actionValueStr = action.value.replace(/\n/g, '');
            const actionValue = transformExpression(actionValueStr, eventName);

            // Prepare combined action expression
            const actionExpression = getActionExpression(actionAttribute, actionOperator, actionValue, actionAttributeProperties);

            // Append action expression
            code += `${tabStr}            ${actionExpression};\n`;

            // Append code to set Dirty flag
            code += `${tabStr}            ${actionAttribute.replace("['Value']", "['Dirty']")} = true;\n`;

            // Call Push Activity PSF if required
            for (const activityEntity of ActivityEntities) {
                if (actionAttribute.includes(`Data['${activityEntity}']`)) {
                    const activityName = actionAttribute.replace(`Data['${activityEntity}']['P']['`, '').replace("']['Value']", '');
                    code += `${tabStr}            gepsf.PushActivity(Data, '${activityName}', '${activityEntity}', '${eventName}', '${processName}');\n`;
                }
            }

            // Append code for detailed logging if enabled
            if (detailedLogging) {
                code += '\n';
                code += `${tabStr}            ${actionAttribute.replace("['Value']", "['Process']")} = '${processName}';\n`;
                code += `${tabStr}            ${actionAttribute.replace("['Value']", "['Rule Group']")} = '${decisionTable.ruleGroup.name}';\n`;
                code += `${tabStr}            ${actionAttribute.replace("['Value']", "['Rule']")} = '${rule.name}';\n`;
            }
        }

        // Append code for detailed logging if enabled
        if (executionLog) {
            code += '\n';
            code += `${tabStr}            if (!execLog['${processName}']) { execLog['${processName}'] = {} };\n`;
            code += `${tabStr}            if (!execLog['${processName}']['${decisionTable.ruleGroup.name}']) { execLog['${processName}']['${decisionTable.ruleGroup.name}'] = {} };\n`;
            code += `${tabStr}            execLog['${processName}']['${decisionTable.ruleGroup.name}']['${rule.name}'] = {};\n`;
        }

        code += `${tabStr}        }\n`;
    }

    // Add code to catch and log errors
    code += `${tabStr}    } catch (err) {\n`;
    code += `${tabStr}        console.log("Error in Event: ${eventName}, Process: ${processName}, Rule Group: ${decisionTable.name}");\n`;
    code += `${tabStr}        console.log("Error Object:", err);\n`;
    code += `${tabStr}        console.log("Rule Trace:", JSON.stringify(execLog));\n`;
    code += `${tabStr}        console.log("Data State:", JSON.stringify(Data));\n`;
    code += `${tabStr}        endEvent = true;\n`;
    code += `${tabStr}        endProcess = true;\n`;
    code += `${tabStr}        fatalErrorArray[0] = true;\n`;
    code += `${tabStr}    }\n`;
    code += `${tabStr}};\n`;

    return { name: funcName, code };
}

/**
 * Retrieves the attribute data from the data model based on the provided entity and attribute.
 *
 * @param {Object} dataModel - The data model object containing entity and attribute information.
 * @param {string} entity - The entity string representing the entity in the data model.
 * @param {string} attribute - The attribute string representing the attribute within the entity.
 * @returns {Object} - The attribute data if found, or an empty object {} if not found.
 */
function getDataModelAttribute(dataModel, entity, attribute) {
    // Check if the data model, entity, and 'P' property exist
    if (dataModel && dataModel[entity] && dataModel[entity]['P']) {
        // Check if the attribute exists within the entity's 'P' property
        if (dataModel[entity]['P'][attribute]) {
            // Return the attribute data if found
            return dataModel[entity]['P'][attribute];
        }
    }

    // Return an empty object if the attribute data is not found
    return {};
}

/**
 * Generates JavaScript function code for a precondition check.
 *
 * @param {string} eventName - The name of the event.
 * @param {Object} preCondition - The precondition object.
 * @param {boolean} [detailedLogging=false] - Flag to enable detailed logging.
 * @param {boolean} [executionLog=false] - Flag to enable execution logging.
 * @param {number} [numTabs=0] - The number of tabs to precede lines with.
 * @returns {string} - The generated JavaScript function code.
 */
function genPreConditionCode(eventName, preCondition, detailedLogging = false, executionLog = false, numTabs = 0) {
    let code = '';

    // Set number of tabs to precede lines with
    const tabStr = '    '.repeat(numTabs);

    // Unpack the precondition object
    const { name, condition } = preCondition;
    const { attribute, operator, expression } = condition;

    // Append Pre Condition name and description comments
    code += `${tabStr}/**\n`;
    code += `${tabStr} * Name: ${preCondition.name}\n`;
    code += `${tabStr} * Description: ${(preCondition.description || '').replace(/\n/g, '')}\n`;
    code += `${tabStr} */\n`;

    // Append function name
    const funcName = `PreCondition_${name}`;
    code += `${tabStr}function ${funcName}() {\n`;

    // Try/Catch precondition logic
    code += `${tabStr}    try {\n`;

    // Prepare condition expression attribute
    const condAttributeStr = `[${attribute.entity}.${attribute.attribute}]`;
    const condAttribute = transformExpression(condAttributeStr, eventName);

    // Prepare condition expression operator
    const condOperator = (operator || '').trim();
    if (!condOperator) {
        code += `${tabStr}        return false;\n`;
        code += `${tabStr}    }\n`;
        code += `${tabStr}};\n`;
        return code;
    }

    // Prepare condition expression value
    const condValueStr = expression.replace(/\n/g, '');
    const condValue = transformExpression(condValueStr, eventName);

    // Prepare combined condition expression
    const condExpression = getConditionExpression(condAttribute, condOperator, condValue);

    // Append condition check
    code += `${tabStr}        if (${condExpression}) {\n`;
    code += `${tabStr}            return true;\n`;
    code += `${tabStr}        } else {\n`;
    code += `${tabStr}            endProcess = true;\n`;
    code += `${tabStr}            return false;\n`;
    code += `${tabStr}        }\n`;

    // Append code for detailed logging if enabled
    if (detailedLogging) {
        code += '\n';
        code += `${tabStr}        ${condAttribute.replace("['Value']", "['PreCondition']")} = '${attribute.entity}.${attribute.attribute} ${operator} ${expression}';\n`;
    }

    // Append code for execution logging if enabled
    if (executionLog) {
        code += '\n';
        code += `${tabStr}        if (!execLog['PreCondition']) { execLog['PreCondition'] = {} };\n`;
        code += `${tabStr}        execLog['PreCondition']['${attribute.entity}.${attribute.attribute}'] = ${condExpression};\n`;
    }

    // Add code to catch and log errors
    code += `${tabStr}    } catch (err) {\n`;
    code += `${tabStr}        console.log("Error in Event: ${eventName}, PreCondition: ${name}");\n`;
    code += `${tabStr}        console.log("Error Object:", err);\n`;
    code += `${tabStr}        console.log("PreCondition Trace:", JSON.stringify(execLog));\n`;
    code += `${tabStr}        console.log("Data State:", JSON.stringify(Data));\n`;
    code += `${tabStr}        endEvent = true;\n`;
    code += `${tabStr}        endProcess = true;\n`;
    code += `${tabStr}        fatalErrorArray[0] = true;\n`;
    code += `${tabStr}        return false;\n`;
    code += `${tabStr}    }\n`;
    code += `${tabStr}};\n`;

    return { name: funcName, code };
}

/**
 * Transforms KLC expression syntax into JavaScript expression syntax.
 *
 * @param {string} expression - The input text containing KLC expressions.
 * @param {string} eventName - The name of the event.
 * @returns {string} - The transformed JavaScript expression.
 */
function transformExpression(expression, eventName) {
    // Remove CallUDF wrapper if present
    if (expression.includes("CallUDF('")) {
        expression = expression.replace("CallUDF('", '').replace("')", '');
    }
    
    // Remove @ symbols
    expression = expression.replace(/[@]/g, '');
    
    // Split the expression into parts based on square brackets
    const parts = expression.split('[');
    let transformedExpression = '';
    
    // Transform each part of the expression
    for (let i = 0; i < parts.length; i++) {
        if (parts[i].includes(']')) {
            const subParts = parts[i].split(']');
            let transformedPart = `[${subParts[0].trim()}]`;
            transformedPart = transformedPart.replace(/[[]/g, "Data['")
                                             .replace(/]/g, "']['Value']")
                                             .replace(/[.]/g, "']['P']['");
            parts[i] = transformedPart;
            if (subParts.length > 1) {
                parts[i] += subParts[1];
            }
        }
        transformedExpression += parts[i];
    }
    
    // Check for functions that require Data object
    for (let i = 0; i < GenFunctionsThatRequireDataObj.length; i++) {
        if (transformedExpression.includes(GenFunctionsThatRequireDataObj[i])) {
            transformedExpression = `gef.${transformedExpression.trim().replace(')', ',Data)')}`;
            break;
        }
    }
    
    // Check for project-specific functions that require Data object
    for (let i = 0; i < GenProjectSpecificFunctionsThatRequireDataObj.length; i++) {
        if (transformedExpression.includes(GenProjectSpecificFunctionsThatRequireDataObj[i])) {
            transformedExpression = `gepsf.${GenProjectSpecificFunctionsThatRequireDataObj[i]}(Data, '${eventName}')`;
            break;
        }
    }
    
    // Check for functions that require a prefix
    for (let i = 0; i < GenFunctionsThatRequirePrefix.length; i++) {
        if (transformedExpression.includes(GenFunctionsThatRequirePrefix[i])) {
            transformedExpression = `gef.${transformedExpression.trim()}`;
            break;
        }
    }
    
    // Check for compound functions that require Data object
    for (let i = 0; i < GenCompoundFunctionsThatRequireDataObj.length; i++) {
        if (transformedExpression.includes(GenCompoundFunctionsThatRequireDataObj[i])) {
            transformedExpression = `gef.CompoundExpr("${transformedExpression.trim()}",Data)`;
            break;
        }
    }
    
    return transformedExpression;
}

/**
 * Generates a condition expression based on the provided condition, operator, and value.
 *
 * @param {string} condition - The condition to evaluate.
 * @param {string} operator - The comparison operator.
 * @param {string} value - The value to compare against.
 * @returns {string} - The generated condition expression.
 */
function getConditionExpression(condition, operator, value) {
    let expression = '';

    switch (operator) {
        case 'is':
            switch (value.toUpperCase()) {
                case 'NULL':
                    expression = `gef.isValueNull(${condition})`;
                    break;
                default:
                    expression = `${condition} == ${value}`;
            }
            break;
        case 'is not':
            switch (value.toUpperCase()) {
                case 'NULL':
                    expression = `!gef.isValueNull(${condition})`;
                    break;
                default:
                    expression = `${condition} != ${value}`;
            }
            break;
        case 'is more than':
            expression = `${condition} > ${value}`;
            break;
        case 'is less than':
            expression = `${condition} < ${value}`;
            break;
        case 'is less than equal to':
            expression = `${condition} <= ${value}`;
            break;
        case 'is more than equal to':
            expression = `${condition} >= ${value}`;
            break;
        case 'is in':
            expression = `gef.isInList(${condition}, ${value})`;
            break;
        case 'is not in':
            expression = `!gef.isInList(${condition}, ${value})`;
            break;
        case 'is found in':
            expression = `${value}.indexOf(${condition}) > -1`;
            break;
        case 'is not found in':
            expression = `${value}.indexOf(${condition}) == -1`;
            break;
        case 'contains':
            expression = `gef.contains(${condition}, ${value})`;
            break;
        case 'does not contain':
            expression = `!gef.contains(${condition}, ${value})`;
            break;
        case 'expression':
            expression = `(${value})`;
            break;
    }

    return expression;
}

/**
 * Compiles and creates a Rule action expression.
 *
 * @param {string} action - The action to perform.
 * @param {string} operator - The operator for the action.
 * @param {string} value - The value associated with the action.
 * @param {Object} properties - The properties of the target attribute.
 * @returns {string} - The compiled action expression.
 */
function getActionExpression(action, operator, value, properties) {
    // If value is empty, return an empty string
    if (value === '') {
        return '';
    }

    // Set End Process flag
    if (value.includes('SetEndProcess()')) {
        return 'endProcess = true;';
    }

    // Set End Event flag
    if (value.includes('SetEndEvent()')) {
        return 'endEvent = true;';
    }

    // Set Fatal Error flag
    if (value.includes('SetFatalError()')) {
        return 'fatalError = true;';
    }

    // Initialize action expression
    let expression = `${action} = `;

    // Prepare value to append to expression
    let newValue = '';
    switch (operator) {
        case 'code':
            newValue = `eval("${value.replace(/"/g, "'")}")`;
            break;

        default:
            // Is the target attribute numeric?
            if (properties.dataType === 'numeric') {
                // Default blank string to 0
                if (value === "''") {
                    newValue = '0';
                }

                // Apply precision if specified in DM
                if (properties.precision || properties.precision === 0) {
                    const precision = Number(properties.precision) < 0 ? 0 : Number(properties.precision);
                    newValue = `gef.round(${value}, ${precision})`;
                } else {
                    newValue = value;
                }
                
            } else {
                newValue = value;
            }
            break;
    }

    // Complete expression and then return
    expression += newValue;
    return expression;
}

/**
 * Generates code to invoke a function.
 *
 * @param {string} functionName - The name of the function to invoke.
 * @param {string} functionCode - The code of the function to invoke.
 * @param {number} [numTabs=0] - The number of tabs to precede lines with.
 * @returns {string} - The generated code to invoke the function.
 */
function genFunctionInvoke(functionName, functionCode, numTabs = 0) {
    let code = '';

    // Set number of tabs to precede lines with
    const tabStr = '    '.repeat(numTabs);

    // Append function code
    code += functionCode;

    // Invoke the function
    code += `\n${tabStr}${functionName}();\n`;

    return code;
}
  
module.exports = {
    evaluateJS,
    createDataModel,
    createJS_DecisionTable,
    createJS_Precondition,
    createDataObjects,
    createOutputRow,
    genEventCode
};