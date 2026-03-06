// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const { StructuredOutputParser } = require('@langchain/core/output_parsers');
const { ChatPromptTemplate } = require('@langchain/core/prompts');

const mdbInterface = require('../../interfaces/MongoDB_Interface_Projects');
const aiInterface = require('../../interfaces/AI_Interface');
const { createChangeSuggestionPrompt, CHANGE_REQUEST_TEMPLATE } = require('../prompts/change-suggestion-prompt');
const { generateNodeMetadataReference } = require('../utils/format-node-metadata');

/**
 * Creates a tool for suggesting specific changes to data flows
 * @returns {import('@langchain/core/tools').Tool} LangChain tool
 */
function createSuggestDataFlowChangesTool() {
    return tool(
        async ({ project_name, project_version, data_flow_name, change_request }, config) => {
            try {
                // Fetch data flow from draft context or database
                const { dataFlow, flowData, fromDraft } = await fetchDataFlow(
                    project_name,
                    project_version,
                    data_flow_name,
                    config
                );

                if (fromDraft) {
                    console.log(`[Agent] Using draft data flow for: ${data_flow_name}`);
                }

                // Extract execution results from config
                const executionResults = extractExecutionResults(config);

                // Generate change suggestions using LLM
                const suggestions = await generateChangeSuggestions(
                    project_name,
                    project_version,
                    dataFlow,
                    flowData,
                    change_request,
                    executionResults
                );

                const summary = `Successfully generated change suggestions for "${data_flow_name}".`;

                return [summary, suggestions];

            } catch (error) {
                console.error('Error in suggest_data_flow_changes tool:', error);
                return JSON.stringify({
                    type: 'error',
                    message: `Error generating change suggestions: ${error.message}`
                });
            }
        },
        {
            name: 'suggest_data_flow_changes',
            description: 'Suggests specific changes to a data flow based on a user request. Returns structured JSON with detailed change suggestions including what to modify, add, or remove. Use this when the user wants to modify, update, or change an existing data flow.',
            responseFormat: 'content_and_artifact',
            schema: z.object({
                project_name: z.string().describe('Name of the project containing the data flow'),
                project_version: z.string().describe('Version of the project'),
                data_flow_name: z.string().describe('Name of the data flow to modify'),
                change_request: z.string().describe('Detailed description of what changes the user wants to make')
            })
        }
    );
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Fetches data flow from draft context or database
 * @param {string} project_name - Project name
 * @param {string} project_version - Project version
 * @param {string} data_flow_name - Data flow name
 * @param {Object} config - LangChain config with configurable context
 * @returns {Promise<Object>} Validated and structured flow data
 * @throws {Error} If flow not found or invalid
 */
async function fetchDataFlow(project_name, project_version, data_flow_name, config) {
    // Check if we have a draft data flow in config that matches this flow
    const draftDataFlow = config?.configurable?.draft_data_flow;
    const isDraftForThisFlow = draftDataFlow && draftDataFlow.name === data_flow_name;

    let dataFlow;
    let fromDraft = false;

    if (isDraftForThisFlow) {
        // Use the draft data flow (which includes unsaved changes)
        dataFlow = draftDataFlow;
        fromDraft = true;
    } else {
        // Fetch the saved data flow from MongoDB
        dataFlow = await mdbInterface.readDataFlow(project_name, project_version, data_flow_name);
    }

    if (!dataFlow) {
        throw new Error(`Data flow "${data_flow_name}" not found in project ${project_name} v${project_version}`);
    }

    // Parse flow data if it's a JSON string
    let flowData = null;
    if (dataFlow.data && dataFlow.data.flow) {
        if (typeof dataFlow.data.flow === 'string') {
            flowData = JSON.parse(dataFlow.data.flow);
        } else {
            flowData = dataFlow.data.flow;
        }
    }

    // If flow data is missing, initialize with empty structure (supports newly created flows)
    if (!flowData || !flowData.nodes) {
        console.log(`[Agent] Initializing empty flow structure for: ${data_flow_name}`);
        flowData = {
            nodes: [],
            edges: [],
            position: [0, 0],
            zoom: 1,
            viewport: { x: 0, y: 0, zoom: 1 }
        };
    }

    // Build standardized structure for generateChangeSuggestions
    return {
        dataFlow: {
            name: dataFlow.name,
            description: dataFlow.description || '',
            data: {
                envVars: dataFlow.data?.envVars || {},
                settings: {
                    flowType: dataFlow.data?.settings?.flowType || 'unknown',
                    executionEngineType: dataFlow.data?.settings?.executionEngineType || 'alasql'
                }
            }
        },
        flowData: flowData,
        fromDraft: fromDraft
    };
}

/**
 * Extracts and formats execution results from config
 * @param {Object} config - LangChain config with configurable context
 * @returns {Object|null} Formatted execution results or null if not available
 */
function extractExecutionResults(config) {
    try {
        const executionResults = config?.configurable?.execution_results;

        if (!executionResults) {
            return null;
        }

        // Parse execution results if it's a string
        let results = executionResults;
        if (typeof executionResults === 'string') {
            try {
                results = JSON.parse(executionResults);
            } catch (parseError) {
                console.warn('Could not parse execution results:', parseError);
                return null;
            }
        }

        // Build a structured summary of the results with actual column names and sample data
        const nodeIds = Object.keys(results);
        
        if (nodeIds.length === 0) {
            return null;
        }

        const summary = {
            totalNodes: nodeIds.length,
            nodes: nodeIds.map(nodeId => {
                const nodeResult = results[nodeId];
                return {
                    nodeId: nodeResult.nodeId,
                    alias: nodeResult.alias,
                    success: nodeResult.success,
                    rowCount: nodeResult.originalRowCount || nodeResult.data?.length || 0,
                    headers: nodeResult.headers || [], // CRITICAL: Actual column names from execution
                    sampleData: nodeResult.data?.slice(0, 5) || [] // Include first 5 rows to show data structure
                };
            })
        };

        return summary;
        
    } catch (error) {
        console.error('Error extracting execution results:', error);
        return null;
    }
}

/**
 * Generates change suggestions using LLM with structured output
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @param {Object} dataFlow - Data flow metadata
 * @param {Object} flowData - Flow structure (nodes and edges)
 * @param {string} changeRequest - User's change request
 * @param {Object|null} executionResults - Execution results with actual column names and data
 * @returns {Promise<Object>} Structured change suggestions
 */
async function generateChangeSuggestions(projectName, projectVersion, dataFlow, flowData, changeRequest, executionResults = null) {
    const model = aiInterface.createLLMModel(0.1, 64000);

    const {
        name: dataFlowName,
        description: dataFlowDescription,
        data: {
            envVars,
            settings: { flowType, executionEngineType }
        }
    } = dataFlow;

    const execEngine = decodeExecutionEngine(executionEngineType);

    // Create output parser with Zod schema
    const outputParser = StructuredOutputParser.fromZodSchema(
        z.object({
            explanation: z.string().describe("Brief overview of the changes being suggested. Use Markdown formatting (bold, bullets, etc.) for better readability."),
            breakdownSteps: z.array(z.object({
                nodeId: z.string().describe("ID of the node being modified, added, or removed"),
                description: z.string().describe("High-level summary of what changes are being made to this node and why")
            })).describe("Array of breakdown steps in logical execution order, one per node being modified"),
            changes: z.array(z.object({
                nodeId: z.string().describe("ID of the node to be modified"),
                nodeType: z.string().describe("Type of the node (e.g., 'sql-query', 'input-file')"),
                nodeName: z.string().describe("Current alias/name of the node"),
                changeType: z.string().describe("Type of change: 'modify', 'add', 'remove', or 'configure'"),
                property: z.string().describe("Property to be changed (e.g., 'queryText', 'fileName')"),
                currentValue: z.string().describe("Current value of the property"),
                newValue: z.string().describe("New value for the property"),
                reasoning: z.string().describe("Explanation of why this specific change is needed")
            })).describe("Array of specific changes to be made"),
            edges: z.array(z.object({
                sourceNodeId: z.string().describe("Source node ID"),
                sourceNodeAlias: z.string().describe("Source node alias/name for display"),
                targetNodeId: z.string().describe("Target node ID"),
                targetNodeAlias: z.string().describe("Target node alias/name for display"),
                reasoning: z.string().describe("Explanation of why this connection is needed")
            })).default([]).describe("Array of edges to create connecting nodes in the data flow")
        })
    );

    // Create prompt using abstracted template
    const systemPrompt = createChangeSuggestionPrompt({
        projectName,
        projectVersion,
        dataFlowName,
        dataFlowDescription,
        flowType,
        execEngine
    });

    const changePrompt = ChatPromptTemplate.fromMessages([
        ['system', systemPrompt],
        ['human', CHANGE_REQUEST_TEMPLATE]
    ]);

    const chain = changePrompt.pipe(model).pipe(outputParser);

    try {
        const response = await chain.invoke({
            flow_structure: JSON.stringify(flowData, null, 2),
            current_edges: JSON.stringify(flowData.edges || [], null, 2),
            user_message: changeRequest,
            node_metadata_reference: generateNodeMetadataReference(),
            execution_results: executionResults ? JSON.stringify(executionResults, null, 2) : 'No execution results available',
            format_instructions: outputParser.getFormatInstructions()
        });

        // Assign step numbers to changes and sort by breakdown step order
        const sortedChanges = assignStepNumbersToChanges(response.breakdownSteps, response.changes);

        return {
            type: 'change_suggestion',
            explanation: response.explanation,
            breakdownSteps: response.breakdownSteps || [],
            changes: sortedChanges,
            edges: response.edges || [],
            requiresConfirmation: true,
            dataFlowName: dataFlowName,
            projectName: projectName,
            projectVersion: projectVersion
        };

    } catch (error) {
        console.error('Error generating change suggestions:', error);
        throw error;
    }
}

/**
 * Decodes the execution engine type from dataflow settings into a readable format
 * @param {string} executionEngineType - The execution engine type from dataflow settings
 * @returns {string} Human-readable execution engine name
 */
function decodeExecutionEngine(executionEngineType = 'alasql') {
    const engineMap = {
        'pyspark': 'PySpark SQL',
        'pyspark-lambda': 'PySpark SQL',
        'pyspark-glue': 'PySpark SQL',
        'alasql': 'AlaSQL',
        'sqlite': 'SQLite'
    };

    return engineMap[executionEngineType] || executionEngineType;
}

/**
 * Assigns step numbers to changes based on their associated breakdown step
 * @param {Array} breakdownSteps - Array of breakdown steps with nodeIds
 * @param {Array} changes - Array of changes to number and sort
 * @returns {Array} Sorted changes with stepNumber assigned
 */
function assignStepNumbersToChanges(breakdownSteps, changes) {
    // Create a map of nodeId to breakdown step index
    const nodeIdToIndex = new Map();
    (breakdownSteps || []).forEach((step, index) => {
        step.stepNumber = index + 1;
        nodeIdToIndex.set(step.nodeId, index);
    });

    // Add stepNumber to changes based on their nodeId and sort by breakdown step order
    return (changes || [])
        .map(change => ({
            ...change,
            stepNumber: (nodeIdToIndex.get(change.nodeId) ?? -1) + 1
        }))
        .sort((a, b) => {
            const indexA = nodeIdToIndex.get(a.nodeId) ?? Number.MAX_SAFE_INTEGER;
            const indexB = nodeIdToIndex.get(b.nodeId) ?? Number.MAX_SAFE_INTEGER;
            return indexA - indexB;
        });
}

module.exports = { createSuggestDataFlowChangesTool };
