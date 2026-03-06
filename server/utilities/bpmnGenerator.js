// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const lifh = require('./../interfaces/Local_Interface_FileHandler.js');
// Define the relative path for downloadable files
const downloadsDirectory = path.join(__dirname, '../downloads');

async function generateProcessBPMN(processNodes) {
    for(const process of processNodes) {
    // Store process name
    const processName = process.processName;

    // Array containing BPMN lines
    const bpmnXml = [];
    // Array containing BPMN diagram lines to be added to bpmnXml to save a loop
    const bpmnDiagram = [];

    // Track existing ids
    const existingIds = new Set();

    // Push BPMN headers
    bpmnXml.push(`<?xml version="1.0" encoding="UTF-8"?>`);
    bpmnXml.push(`<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:dmn="http://www.omg.org/spec/DMN/20151101/dmn.xsd" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="${generateIdDMN(existingIds)}" targetNamespace="http://bpmn.io/schema/bpmn">`);

    // Push BPMN Process block
    let processId = generateIdDMN(existingIds);
    bpmnXml.push(`\t<bpmn:process id="${processId}" name="${processName}" isExecutable="true">`);

    // Push BPMN Diagram & Plane blocks
    bpmnDiagram.push(`\t<bpmndi:BPMNDiagram id="BPMNDiagram">`);
    bpmnDiagram.push(`\t\t<bpmndi:BPMNPlane id="BPMNPlane" bpmnElement="${processId}">`);

    // Push start event
    let currentId = generateIdDMN(existingIds);
    let flowId = generateIdDMN(existingIds);
    let nextId = generateIdDMN(existingIds);
    bpmnXml.push(`\t\t<bpmn:startEvent id="${currentId}">`);
    bpmnXml.push(`\t\t\t<bpmn:outgoing>${flowId}</bpmn:outgoing>`);
    bpmnXml.push(`\t\t</bpmn:startEvent>`);
    bpmnXml.push(`\t\t<bpmn:sequenceFlow id="${flowId}" sourceRef="${currentId}" targetRef="${nextId}" />`);
    bpmnDiagram.push(`\t\t\t<bpmndi:BPMNShape id="${generateIdDMN(existingIds)}" bpmnElement="${currentId}">`);
    bpmnDiagram.push(`\t\t\t\t<dc:Bounds x="144" y="100" width="36" height="36" />`);
    bpmnDiagram.push(`\t\t\t</bpmndi:BPMNShape>`);
    bpmnDiagram.push(`\t\t\t<bpmndi:BPMNEdge id="${generateIdDMN(existingIds)}" bpmnElement="${flowId}">`);
    bpmnDiagram.push(`\t\t\t\t<di:waypoint x="180" y="118" />`);
    bpmnDiagram.push(`\t\t\t\t<di:waypoint x="240" y="118" />`);
    bpmnDiagram.push(`\t\t\t</bpmndi:BPMNEdge>`);

    // get array of rule groups in process
    const ruleData = process.ruleGroups;

    // coordinate variables for bpmn shape
    let bpmn_x = 80;
    let bpmn_y = 78;
    const bpmn_width = 100;
    const bpmn_height = 80;

    // Loop through rule groups
    for (let i = 0; i < ruleData.length; i++) {
        const rule = ruleData[i].props.decisionTable;
        let rgName = rule.name;
        // Define business rule task
        bpmnXml.push(`\t\t<bpmn:businessRuleTask id="${nextId}" name="${rgName}">`);
        bpmnXml.push(`\t\t\t<bpmn:extensionElements>`);
        bpmnXml.push(`\t\t\t\t<dmn:definitions id="${generateIdDMN(existingIds)}" uri="${rgName}.dmn" />`);
        bpmnXml.push(`\t\t\t</bpmn:extensionElements>`);
        bpmnXml.push(`\t\t\t<bpmn:incoming>${flowId}</bpmn:incoming>`);
        currentId = nextId;
        flowId = generateIdDMN(existingIds);
        nextId = generateIdDMN(existingIds);
        bpmnXml.push(`\t\t\t<bpmn:outgoing>${flowId}</bpmn:outgoing>`);
        bpmnXml.push(`\t\t</bpmn:businessRuleTask>`);
        bpmnXml.push(`\t\t<bpmn:sequenceFlow id="${flowId}" sourceRef="${currentId}" targetRef="${nextId}" />`);
        bpmn_x += 160;
        bpmnDiagram.push(`\t\t\t<bpmndi:BPMNShape id="${generateIdDMN(existingIds)}" bpmnElement="${currentId}">`);
        bpmnDiagram.push(`\t\t\t\t<dc:Bounds x="${bpmn_x}" y="${bpmn_y}" width="${bpmn_width}" height="${bpmn_height}" />`);
        bpmnDiagram.push(`\t\t\t</bpmndi:BPMNShape>`);
        bpmnDiagram.push(`\t\t\t<bpmndi:BPMNEdge id="${generateIdDMN(existingIds)}" bpmnElement="${flowId}">`);
        bpmnDiagram.push(`\t\t\t\t<di:waypoint x="${bpmn_x + 100}" y="118" />`);
        bpmnDiagram.push(`\t\t\t\t<di:waypoint x="${bpmn_x + 160}" y="118" />`);
        bpmnDiagram.push(`\t\t\t</bpmndi:BPMNEdge>`);
        generateDMN(rule, processName);
    }

    // Push end event
    bpmnXml.push(`\t\t<bpmn:endEvent id="${nextId}">`);
    bpmnXml.push(`\t\t\t<bpmn:incoming>${flowId}</bpmn:incoming>`);
    bpmnXml.push(`\t\t</bpmn:endEvent>`);
    bpmn_x += 160;
    bpmnDiagram.push(`\t\t\t<bpmndi:BPMNShape id="${generateIdDMN(existingIds)}" bpmnElement="${nextId}">`);
    bpmnDiagram.push(`\t\t\t\t<dc:Bounds x="${bpmn_x}" y="100" width="36" height="36" />`);
    bpmnDiagram.push(`\t\t\t</bpmndi:BPMNShape>`);

    // Close BPMN Process block
    bpmnXml.push('\t</bpmn:process>');

    // Close BPMN Diagram blocks
    bpmnDiagram.push(`\t\t</bpmndi:BPMNPlane>`);
    bpmnDiagram.push(`\t</bpmndi:BPMNDiagram>`);

    // Add BPMN diagram lines to bpmnXML
    bpmnXml.push(...bpmnDiagram);

    // Close definitions block
    bpmnXml.push('</bpmn:definitions>');

    // Stringify array
    const content = bpmnXml.join('\n');

    const fileName = `${processName}`.replace(/[^a-z0-9_-]/gi, '') + `.bpmn`;
    const dirPath = downloadsDirectory + '/' + processName;
    await lifh.writeFileData(dirPath, fileName, content, 'bpmn');
}
    
}


/**
 * Generate unique DMN component id
 * @param {Set} existingIds - set of already generated DMN component ids
 * @return {string} - new DMN component id
 */
function generateIdDMN(existingIds = new Set()) {
    // Generate random component parts of id
    const idPart1 = getRandomStrDMN(8);
    const idPart2 = getRandomStrDMN(4);
    const idPart3 = getRandomStrDMN(4);
    const idPart4 = getRandomStrDMN(4);
    const idPart5 = getRandomStrDMN(12);

    // Stitch together component parts of id
    let newId = `_${idPart1}-${idPart2}-${idPart3}-${idPart4}-${idPart5}`;

    // If existing id, regenerate recursively
    if (existingIds.has(newId)) {
        return generateIdDMN(existingIds);
    } else {
        existingIds.add(newId);
        return newId;
    }
}

/**
 * Generate random alphanumeric string of specified length
 * @param {number} len - desired string length
 * @return {string} - random alphanumeric string of length len
 */
function getRandomStrDMN(len) {
    let str = Math.random().toString(16).substring(2, 2 + len);

    for (let i = 0; i < 5; i++) {
        if (str.length !== len) {
            str = Math.random().toString(16).substring(2, 2 + len);
            break;
        }
    }
    return str.toUpperCase();
}

async function generateDMN(ruleGroup, processName) {
    // Store Rule Group name
    const ruleGroupName = ruleGroup.name;

    // Array containing DMN lines
    const dmnXml = [];

    // Track existing ids
    const existingIds = new Set();

    // Push DMN headers
    dmnXml.push(`<?xml version="1.0" encoding="UTF-8"?>`);
    dmnXml.push(`<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/20191111/DMNDI/" xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/" xmlns:camunda="http://camunda.org/schema/1.0/dmn" xmlns:modeler="http://camunda.org/schema/modeler/1.0" id="Definitions_01hdyjr" name="DRD" namespace="http://camunda.org/schema/1.0/dmn" exporter="Camunda Modeler" exporterVersion="5.29.0" modeler:executionPlatform="Camunda Platform" modeler:executionPlatformVersion="7.22.0">`);
    const decision_id = generateIdDMN(existingIds);

    // Currently only implemented for one action entity
    dmnXml.push(`\t<decision id="${decision_id}" name="${ruleGroupName}">`);
    dmnXml.push(`\t\t<decisionTable id="${generateIdDMN(existingIds)}" hitPolicy="FIRST">`);

    // Inputs
    for (let i = 0; i < ruleGroup.actions.length; i++) {
        dmnXml.push(`\t\t\t<input id="${generateIdDMN(existingIds)}" label="${ruleGroup.actions[i].action}" camunda:inputVariable="${ruleGroup.actions[i].action}">`);
        dmnXml.push(`\t\t\t\t<inputExpression id="${generateIdDMN(existingIds)}" typeRef="string">`);
        dmnXml.push(`\t\t\t\t\t<text></text>`);
        dmnXml.push(`\t\t\t\t</inputExpression>`);
        dmnXml.push(`\t\t\t</input>`);
    }

    // Adding Conditions as Inputs
    for (let i = 0; i < ruleGroup.conditions.length; i++) {
        dmnXml.push(`\t\t\t<input id="${generateIdDMN(existingIds)}" label="${ruleGroup.conditions[i].condition}" camunda:inputVariable="${ruleGroup.conditions[i].condition}">`);
        dmnXml.push(`\t\t\t\t<inputExpression id="${generateIdDMN(existingIds)}" typeRef="string">`);
        dmnXml.push(`\t\t\t\t\t<text></text>`);
        dmnXml.push(`\t\t\t\t</inputExpression>`);
        dmnXml.push(`\t\t\t</input>`);
    }
    
    // Self-closing output definitions
    for (let i = 0; i < ruleGroup.actions.length; i++) {
        dmnXml.push(`\t\t\t<output id="${generateIdDMN(existingIds)}" label="${ruleGroup.actions[i].action}" name="${ruleGroup.actions[i].action}" typeRef="string" />`);
    }

    // Rules
    for (let i = 0; i < ruleGroup.rules.length; i++) {
        dmnXml.push(`\t\t\t<rule id="${generateIdDMN(existingIds)}">`);
        // Adding inputs as inputEntry objects
        for (let j = 0; j < ruleGroup.rules[i].actions.length; j++) {
            dmnXml.push(`\t\t\t\t<inputEntry id="${generateIdDMN(existingIds)}">`);
            dmnXml.push(`\t\t\t\t\t<text></text>`);
            dmnXml.push(`\t\t\t\t</inputEntry>`);
        }
        // Adding conditions as inputEntry objects if any exist
        for (let j = 0; j < ruleGroup.rules[i].conditions.length; j++) {
            const currentCondition = ruleGroup.rules[i].conditions[j];
            const operatorMap = {
                "is": "==",
                "is not": "!=",
                "is more than": "&gt;",
                "is less than": "&lt;",
                "is less than equal to": "&lt;=",
                "is more than equal to": "&gt;="
            };
            const operator = operatorMap[currentCondition.operator];
            const value = currentCondition.value;
            
            dmnXml.push(`\t\t\t\t<inputEntry id="${generateIdDMN(existingIds)}">`);
            dmnXml.push(`\t\t\t\t\t<text>${operator}${value}</text>`);
            dmnXml.push(`\t\t\t\t</inputEntry>`);
        }
        for (let j = 0; j < ruleGroup.rules[i].actions.length; j ++) {
            dmnXml.push(`\t\t\t\t<outputEntry id="${generateIdDMN(existingIds)}">`);
            if (ruleGroup.rules[i].actions[j].operator === "set to") {
                dmnXml.push(`\t\t\t\t\t<text>"${ruleGroup.rules[i].actions[j].value}"</text>`);
            }
            dmnXml.push(`\t\t\t\t</outputEntry>`);
        }
        dmnXml.push(`\t\t\t</rule>`);
    }
    
    // Push DMN footers & base diagram TODO: Update diagram to show multiple decision tables
    dmnXml.push(`\t\t</decisionTable>`)
    dmnXml.push(`\t</decision>`);
    dmnXml.push(`\t<dmndi:DMNDI>`);
    dmnXml.push(`\t\t<dmndi:DMNDiagram>`);
    dmnXml.push(`\t\t\t<dmndi:DMNShape dmnElementRef="${decision_id}">`);
    dmnXml.push(`\t\t\t\t<dc:Bounds height="80" width="180" x="140" y="120" />`);
    dmnXml.push(`\t\t\t</dmndi:DMNShape>`);
    dmnXml.push(`\t\t</dmndi:DMNDiagram>`);
    dmnXml.push(`\t</dmndi:DMNDI>`);
    dmnXml.push(`</definitions>`);

    const content = dmnXml.join('\n');

    const fileName = `${ruleGroupName}`.replace(/[^a-z0-9_-]/gi, '') + `.dmn`;
    const dirPath = downloadsDirectory + '/' + processName;
    await lifh.writeFileData(dirPath, fileName, content, 'dmn');
    return content;
}

module.exports = {
    generateProcessBPMN
};