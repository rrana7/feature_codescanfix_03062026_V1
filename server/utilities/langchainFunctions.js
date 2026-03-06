// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { ChatPromptTemplate } = require('@langchain/core/prompts');
const { StringOutputParser, StructuredOutputParser } = require('@langchain/core/output_parsers');
const { z } = require('zod');

// Interface to instantiate LLM instances
const { createLLMModel } = require('../interfaces/AI_Interface.js');

// Load environment variables
require('dotenv').config();


/**
 * Helper function to prepare simplified dataflow structure for LLM analysis.
 * Removes large binary fields and truncates long text for better LLM performance.
 * 
 * @param {Array} dataFlows - Array of dataflow objects with {name, description, data}
 * @returns {Array} - Simplified dataflow structure suitable for LLM processing
 */
function prepareSimplifiedFlows(dataFlows) {
    return dataFlows.map(df => {
        try {
            const flowData = JSON.parse(df.data?.flow || '{}');
            const nodes = (flowData.nodes || []).map(node => {
                // Get all props, excluding large/unnecessary fields
                const props = { ...(node.data?.props || {}) };
                
                // Remove large binary/data fields that don't help with documentation
                delete props.fileData;
                delete props.validated;
                
                // Truncate very long query text for readability
                if (props.queryText && props.queryText.length > 500) {
                    props.queryText = props.queryText.substring(0, 500) + '... [truncated]';
                }
                
                return {
                    id: node.id,
                    name: props.alias,
                    type: node.type,
                    position: node.position, // Include position for context
                    props: props // Include ALL properties for comprehensive context
                };
            });
            
            // Include edges for understanding data flow connections
            const edges = (flowData.edges || []).map(edge => ({
                source: edge.source,
                target: edge.target,
                sourceHandle: edge.sourceHandle,
                targetHandle: edge.targetHandle
            }));
            
            return {
                name: df.name,
                description: df.description || '',
                nodeCount: nodes.length,
                nodes: nodes,
                edges: edges
            };
        } catch (error) {
            console.error(`Error parsing dataflow ${df.name}:`, error);
            return {
                name: df.name,
                description: df.description || '',
                nodeCount: 0,
                nodes: [],
                edges: []
            };
        }
    });
}

/**
 * Analyzes SQL query based on specified action
 * @param {string} action - Type of analysis ('identify_issues' or 'best_practices')
 * @param {Object} node - The node configuration object containing SQL query
 * @param {Array} inputData - Array of objects containing input id, name, headers, and sample rows
 * @param {Object} dataFlowSettings - Settings for the data flow
 * @returns {Promise<Object>} - A promise that resolves to an object containing recommended changes and fixed query
 */
async function analyzeSQLQuery(action, node, inputData, dataFlowSettings) {
    // SQL Execution Engine
    const execEngine = decodeExecutionEngine(dataFlowSettings.executionEngineType);

    // Create new model instance
    const model = createLLMModel(0.1, 5000);

    // Create output parser with Zod schema
    const outputParser = StructuredOutputParser.fromZodSchema(
        z.object({
            changes: z.array(z.string()).describe("Array of changes needed, each starting with an action verb. Do not include numbers or prefixes."),
            updatedQuery: z.string().describe("The corrected SQL query with all changes applied")
        })
    );

    // Create different system and human messages based on action
    const messages = {
        identify_issues: {
            system: `You are an SQL expert who STRICTLY analyzes queries for ${execEngine} to find CRITICAL EXECUTION ISSUES ONLY.
    
                Your task is to ONLY identify problems that would cause the query to fail execution:
                1. Syntax errors specific to ${execEngine}
                2. Missing or incorrect table/column references based on the provided input data
                3. Data type mismatches that would cause runtime errors
                4. Invalid JOIN conditions or WHERE clauses that would prevent execution
                
                IMPORTANT RULES:
                - If the query will execute without errors, you MUST return an empty array for changes
                - DO NOT suggest style improvements
                - DO NOT suggest optional enhancements
                - DO NOT suggest performance optimizations
                - DO NOT add comments to the SQL query
                - ONLY include changes that are absolutely necessary for the query to execute
                
                Each required change should:
                - Start with an action verb
                - Not include numbering or prefixes
                - Clearly describe a fix for an execution-blocking issue`,
    
            human: `Analyze this SQL query ONLY for execution-blocking issues. Remember:
                - Return empty array if query will execute without errors
                - Do not suggest any style or optimization improvements
                - Do not add any comments to the SQL query
                
                SQL Query:
                {query}
                
                Available Input Data:
                {inputData}
                
                Format instructions:
                {format_instructions}`
        },
        
        best_practices: {
            system: `You are an SQL expert who analyzes queries for ${execEngine} and recommends best practice improvements. Focus on enhancing query quality:
                1. Query structure and readability
                2. Performance optimization opportunities
                3. SQL style guide compliance
                4. Better naming conventions
                5. Improved JOIN strategies
                
                IMPORTANT:
                - Do not add any comments to the SQL query
                - List all recommended improvements for better code quality
                - Each suggestion should start with an action verb and not include numbering or prefixes
                - Focus on style and optimization, not execution-blocking issues`,
    
            human: `Analyze this SQL query for style and best practice improvements. Do not add any comments to the SQL query:
    
                SQL Query:
                {query}
                
                Available Input Data:
                {inputData}
                
                Format instructions:
                {format_instructions}`
        }
    };
    

    // Create prompt template
    const prompt = ChatPromptTemplate.fromMessages([
        ['system', messages[action].system],
        ['human', messages[action].human]
    ]);

    // Create chain
    const chain = prompt.pipe(model).pipe(outputParser);

    // Call the chain
    const response = await chain.invoke({
        query: node.props.queryText,
        inputData: JSON.stringify(inputData, null, 2),
        format_instructions: outputParser.getFormatInstructions()
    });

    return {
        changes: response.changes,
        updatedQuery: response.updatedQuery
    };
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
 * Generates documentation for an entire project (all dataflows) with a single LLM call.
 * Much simpler and more efficient than calling LLM for each node/flow individually.
 * 
 * @param {string} projectType - Type of the project
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Array} dataFlows - Array of dataflow objects with {name, description, data}
 * @returns {Promise<Object>} - Returns project documentation object
 */
async function genProjectDocumentation(projectType, projectName, projectVersion, dataFlows) {
    console.log(`Generating project documentation for ${projectName} v${projectVersion} (${dataFlows.length} dataflows)`);
    
    // Prepare simplified dataflow structure for LLM (no expensive processing)
    const simplifiedFlows = prepareSimplifiedFlows(dataFlows);
    
    // Create single comprehensive prompt for entire project documentation
    const model = createLLMModel(0.1, 16000);
    
    const outputParser = StructuredOutputParser.fromZodSchema(
        z.object({
            projectSummary: z.string().describe("A single paragraph (3-7 sentences) written for business users that explains what the project does, its purpose, and business value. Avoid technical jargon and focus on business outcomes."),
            keyObservations: z.string().describe("1-5 bullet points (use •) highlighting the most important aspects of what the project accomplishes. Each bullet should be 1 sentence maximum. Focus on business-critical insights that a business user would care about. Format as:\n• First key observation\n• Second key observation\n• Third key observation\n• Fourth key observation\n• Fifth key observation"),
            dataFlowDocumentation: z.array(z.object({
                flowName: z.string().describe("Name of the dataflow"),
                flowDescription: z.string().describe("1-2 paragraph summary of what this dataflow accomplishes"),
                nodes: z.array(z.object({
                    id: z.string().describe("Node ID"),
                    name: z.string().describe("Node name/alias"),
                    type: z.string().describe("Node type"),
                    description: z.string().describe("Clear explanation of what this node does and its role. Maximum 2 sentences."),
                    logicOverview: z.string().describe("Technical details about data processing, transformations, or operations. Maximum 2 sentences.")
                }))
            }))
        })
    );
    
    const prompt = ChatPromptTemplate.fromMessages([
        ['system', `You are a business documentation expert specializing in explaining technical systems to business users. Generate comprehensive documentation for a data integration project.

Project Context:
- Project Name: ${projectName}
- Project Version: ${projectVersion}
- Project Type: ${projectType}
- Number of Dataflows: ${dataFlows.length}

Your task:
1. Generate a PROJECT SUMMARY as a single paragraph (3-5 sentences):
   - Written for BUSINESS USERS, not technical users
   - Explain what the project does and its business value
   - Avoid technical jargon and implementation details
   - Focus on business outcomes and capabilities
   - Keep it concise and easily readable

2. Generate KEY OBSERVATIONS as exactly 5 bullet points:
   - Use bullet symbol (•) for each point
   - Each bullet is ONE sentence maximum
   - Highlight the most important business-critical aspects
   - Focus on what a business user would care about
   - Pull out insights about data sources, transformations, outputs, business logic, etc.
   - Format example:
     • First critical observation about the project
     • Second important insight
     • Third key capability
     • Fourth significant aspect
     • Fifth essential feature

3. For EACH dataflow, provide:
   - A clear 1-2 paragraph summary of what the dataflow accomplishes
   - For EACH node in the dataflow:
     * id: Use the exact node ID from the input
     * name: Use the node's alias from props.alias (this is the user-friendly display name). This is REQUIRED - always populate this field with the alias value provided in the input data.
     * type: Use the exact node type
     * description: Clear explanation of what the node does (MAXIMUM 2 SENTENCES)
     * logicOverview: Technical details about data processing (MAXIMUM 2 SENTENCES)

Guidelines:
- Write primarily for BUSINESS USERS, not technical audiences
- Focus on WHAT the system does and WHY, not HOW
- Be concise - respect all sentence limits
- Use clear, professional language without jargon
- IMPORTANT: Always use the 'name' field from the input data (which contains props.alias) in your output's 'name' field.`],
        ['human', `Generate complete documentation for this project structure:

{dataFlowStructure}

Format instructions:
{format_instructions}`]
    ]);
    
    const chain = prompt.pipe(model).pipe(outputParser);
    
    try {
        const documentation = await chain.invoke({
            dataFlowStructure: JSON.stringify(simplifiedFlows, null, 2),
            format_instructions: outputParser.getFormatInstructions()
        });
        
        return {
            projectType,
            projectName,
            projectVersion,
            projectSummary: documentation.projectSummary,
            keyObservations: documentation.keyObservations,
            dataFlowDocumentation: documentation.dataFlowDocumentation
        };
        
    } catch (error) {
        console.error('Error generating project documentation:', error);
        
        // Fallback: return basic structure with error information
        return {
            projectType,
            projectName,
            projectVersion,
            projectSummary: `Project ${projectName} (v${projectVersion}) contains ${dataFlows.length} dataflow(s). Documentation generation encountered an error: ${error.message}`,
            keyObservations: `• Documentation generation failed\n• Error: ${error.message}\n• Project contains ${dataFlows.length} dataflow(s)\n• Manual review recommended\n• Contact support if issue persists`,
            dataFlowDocumentation: simplifiedFlows.map(flow => ({
                flowName: flow.name,
                flowDescription: flow.description || 'No description available',
                nodes: flow.nodes.map(node => ({
                    id: node.id,
                    name: node.name,
                    type: node.type,
                    description: node.description || `${node.type} node`,
                    logicOverview: 'Documentation generation failed. See node configuration for details.'
                }))
            }))
        };
    }
}

/**
 * Generates user stories and acceptance criteria for an entire project organized by data flow.
 * Analyzes each dataflow to identify business features and associated user stories.
 * 
 * @param {string} projectType - Type of the project
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Array} dataFlows - Array of dataflow objects with {name, description, data}
 * @returns {Promise<Object>} - Returns user stories object with dataFlows array containing features
 */
async function genUserStories(projectType, projectName, projectVersion, dataFlows) {
    console.log(`Generating user stories for ${projectName} v${projectVersion} (${dataFlows.length} dataflows)`);
    
    // Create LLM model
    const model = createLLMModel(0.1, 16000);
    
    // Define schema for a single dataflow's features and stories
    const dataFlowSchema = z.object({
        dataFlowName: z.string().describe("Name of the data flow"),
        features: z.array(z.object({
            featureName: z.string().describe("Clear, business-focused name for this feature (3-7 words)"),
            featureDescription: z.string().describe("Brief description of what this feature achieves from a business perspective (1-2 sentences describing the purpose and business value within this data flow)"),
            userStories: z.array(z.object({
                storyId: z.string().describe("Unique story ID in format FEATURE-###  (use abbreviated feature name + sequential number)"),
                storyDetails: z.string().describe("User story in format 'As a [user], I want to [action] so that [benefit]' (1-2 sentences maximum)"),
                acceptanceCriteria: z.string().describe("3-5 numbered acceptance criteria describing testable conditions. Each criterion should be clear, specific, and measurable. Format as:\n1. First acceptance criterion\n2. Second acceptance criterion\n3. Third acceptance criterion"),
                testCases: z.string().describe("Corresponding test cases for each acceptance criterion. Each test case should describe how to verify the acceptance criterion. Format as:\n1. Test case for first criterion\n2. Test case for second criterion\n3. Test case for third criterion"),
                vectorDescription: z.string().describe("CRITICAL: 80-120 words, UNDER 1000 characters. Single continuous paragraph combining storyDetails, acceptanceCriteria, and testCases into a searchable description for semantic search. No headers, labels, or line breaks. Format as one flowing paragraph that naturally integrates all story information.")
            }))
        })).describe("Array of 1-3 business features specific to this data flow")
    });
    
    const outputParser = StructuredOutputParser.fromZodSchema(
        z.object({
            dataFlows: z.array(dataFlowSchema).describe("Array of data flows with their specific features and user stories")
        })
    );
    
    // Prepare simplified dataflow structure for LLM analysis
    const simplifiedFlows = prepareSimplifiedFlows(dataFlows);
    
    const prompt = ChatPromptTemplate.fromMessages([
        ['system', `You are a business analyst expert specializing in translating technical data integration projects into business features and user stories for stakeholders.

Project Context:
- Project Name: ${projectName}
- Project Version: ${projectVersion}
- Project Type: ${projectType}
- Number of Dataflows: ${dataFlows.length}

Your task:
1. ANALYZE EACH DATA FLOW INDIVIDUALLY to identify its specific business features
   - Each data flow represents a distinct process or workflow
   - Features should be specific to what THAT data flow accomplishes
   - Typical data flow has 1-3 major features
   - Look for patterns like: data ingestion, data transformation, reporting, data quality, integration, etc.

2. For EACH DATA FLOW:
   - dataFlowName: Name of the data flow (from provided data)
   - features: Array of 1-3 business features specific to this data flow

3. For EACH FEATURE within a data flow:
   - featureName: Clear, business-focused name (3-7 words, avoid technical jargon)
   - featureDescription: Brief overview specific to this data flow (1-2 sentences explaining the purpose and value)
   - userStories: 2-4 user stories per feature

4. For EACH USER STORY:
   - storyId: Format as ABBREVIATED_FEATURE_NAME-###
     * Example: "Data Quality Validation" → "DQ-001", "DQ-002"
     * Example: "Customer Data Integration" → "CUST-001", "CUST-002"
     * Use 2-6 character abbreviations that are intuitive
     * Sequential numbering starting at 001 (unique within the feature)
   
   - storyDetails: Standard user story format (1-2 sentences MAXIMUM)
     * "As a [type of user], I want to [action/capability] so that [business benefit]"
     * Be specific about the user role (data analyst, business user, auditor, etc.)
     * Focus on business outcomes, not technical implementation
   
   - acceptanceCriteria: Exactly 3-5 numbered testable criteria
     * Each criterion should be specific, measurable, and testable
     * Focus on WHAT should happen, not HOW
     * Use clear success metrics when possible
     * Format with numbers (1. 2. 3.) not bullets
   
   - testCases: Corresponding test case for EACH acceptance criterion (must match the numbering)
     * Each test case describes HOW to verify the corresponding acceptance criterion
     * Be specific about the testing approach and expected outcome
     * Use same numbering as acceptance criteria (1. 2. 3.)

IMPORTANT GUIDELINES:
- Write for BUSINESS USERS who need to understand data flow value
- Features should represent business capabilities specific to each data flow
- User stories should describe business needs related to that data flow
- Acceptance criteria must be testable and specific
- Use professional, clear language without technical jargon
- Story IDs must be unique within each feature
- Be consistent with abbreviations within a feature

EXAMPLE OUTPUT STRUCTURE:
Data Flow: "Customer_Data_Ingestion"
  Feature: "Data Ingestion and Validation"
  Description: "Automates collection of customer data and validates quality before loading."
    - DI-001: As a data analyst, I want to automatically ingest customer data so that I have current information
      Acceptance Criteria:
      1. CRM system is queried on schedule
      2. Data is loaded into staging area
      3. Ingestion logs capture errors
      
      Test Cases:
      1. Verify job executes and queries CRM within expected time
      2. Confirm staging table contains records with correct data types
      3. Check log file contains entries with success/failure status`],
        ['human', `Analyze these data flows and generate features with user stories for EACH data flow:

{dataFlowStructure}

Format instructions:
{format_instructions}`]
    ]);
    
    const chain = prompt.pipe(model).pipe(outputParser);
    
    try {
        const result = await chain.invoke({
            dataFlowStructure: JSON.stringify(simplifiedFlows, null, 2),
            format_instructions: outputParser.getFormatInstructions()
        });
        
        return {
            projectType,
            projectName,
            projectVersion,
            dataFlows: result.dataFlows
        };
        
    } catch (error) {
        console.error('Error generating user stories:', error);
        
        // Fallback: return basic structure with error information
        return {
            projectType,
            projectName,
            projectVersion,
            dataFlows: [{
                dataFlowName: 'Error Generating User Stories',
                features: [{
                    featureName: 'Error Recovery',
                    featureDescription: 'Please try regenerating or contact support if the issue persists.',
                    userStories: [{
                        storyId: 'ERROR-001',
                        storyDetails: 'As a user, I need the user stories generation to complete successfully so that I can understand the project requirements.',
                        acceptanceCriteria: '1. User stories generation completes without errors\n2. All features are identified and documented\n3. User stories follow the standard format',
                        testCases: '1. Attempt to regenerate user stories and verify completion without errors\n2. Review generated features list to ensure all project aspects are covered\n3. Check each user story follows the As a/I want/So that format with numbered criteria'
                    }]
                }]
            }]
        };
    }
}

/**
 * Generates attribute-level lineage for a single data flow
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} dataFlowDescription - Description of the data flow
 * @param {Object} flowData - Parsed flow data with nodes and edges
 * @returns {Promise<Object>} - Returns lineage object with Mermaid diagram
 */
async function genFlowLineage(projectName, projectVersion, dataFlowName, dataFlowDescription, flowData) {
    console.log(`Generating lineage for flow: ${dataFlowName}`);
    
    try {
        // Parse flow data
        let parsedFlow;
        if (typeof flowData === 'string') {
            parsedFlow = JSON.parse(flowData);
        } else {
            parsedFlow = flowData;
        }

        // Extract and simplify node information
        const nodes = (parsedFlow.nodes || []).map(node => {
            const nodeData = {
                id: node.id,
                type: node.type,
                alias: node.data?.props?.alias || node.id,
                name: node.data?.props?.name || node.type
            };

            // Include relevant properties based on node type
            if (node.type === 'input-file' || node.type === 'input-database') {
                nodeData.properties = {
                    alias: node.data?.props?.alias
                };
            } else if (node.type === 'data-transform') {
                nodeData.properties = {
                    alias: node.data?.props?.alias,
                    sourceName: node.data?.props?.sourceName,
                    columnMapping: (node.data?.props?.columnMapping || []).map(col => ({
                        include: col.include,
                        source: col.source,
                        target: col.target,
                        transform: col.transform,
                        existing: col.existing
                    }))
                };
            } else if (node.type === 'decision-table') {
                const actions = node.data?.props?.decisionTable?.actions || [];
                nodeData.properties = {
                    alias: node.data?.props?.alias,
                    sourceName: node.data?.props?.sourceName,
                    newAttributes: actions
                        .filter(action => action.newAttribute)
                        .map(action => ({
                            entity: action.entity,
                            attribute: action.attribute
                        }))
                };
            } else if (node.type === 'data-merge') {
                nodeData.properties = {
                    alias: node.data?.props?.alias,
                    sourceNames: node.data?.props?.sourceNames
                };
            } else if (node.type === 'sql-query') {
                nodeData.properties = {
                    alias: node.data?.props?.alias,
                    sourceNames: node.data?.props?.sourceNames,
                    queryText: node.data?.props?.queryText
                };
            } else if (node.type === 'output-file' || node.type === 'output-database') {
                nodeData.properties = {
                    alias: node.data?.props?.alias,
                    sourceName: node.data?.props?.sourceName
                };
            }

            return nodeData;
        });

        const edges = (parsedFlow.edges || []).map(edge => ({
            source: edge.source,
            target: edge.target
        }));

        // Create LLM model
        const model = createLLMModel(0.1, 16000);

        // Create output parser with Zod schema for lineage
        const outputParser = StructuredOutputParser.fromZodSchema(
            z.object({
                flowName: z.string().describe("Name of the data flow"),
                mermaidDiagram: z.string().describe("Complete Mermaid flowchart syntax (graph LR) showing attribute-level lineage")
            })
        );

        const prompt = ChatPromptTemplate.fromMessages([
            ['system', `You are a data lineage expert who creates clear, comprehensive Mermaid flowchart diagrams showing attribute-level data lineage.

Your task is to generate a Mermaid flowchart (graph LR) that shows complete attribute-level lineage for this data flow.

LINEAGE RULES:
1. Show complete attribute-level lineage for all source attributes
2. For each input table, list every attribute extracted and trace its path through the flow
3. Use format: source_table.attribute -> node1.attribute -> node2.attribute -> final_output.attribute
4. Include all transformation steps and intermediate nodes
5. When attributes are passed through without transformation, still show the path
6. When new attributes are derived (in transforms or decision tables), show them as new branches

MERMAID SYNTAX GUIDELINES:
- Start with: graph LR
- Use node format: NodeID["table_name.attribute"]
- Use arrows: -->
- Group related attributes visually when possible
- Keep node IDs simple (e.g., N1, N2, N3, etc.)
- Ensure all attributes from inputs are traced to outputs
- For transforms: show source attribute -> transformed attribute (even if just renamed)
- For decision tables: show input attributes -> new derived attributes
- For merges/joins: show attributes from all input sources flowing to merged output
- For SQL queries: infer attribute flow from the query logic

EXAMPLE STRUCTURE:
graph LR
    N1["input1.customer_id"] --> N3["transform1.customer_id"]
    N2["input1.name"] --> N4["transform1.full_name"]
    N3 --> N5["output1.customer_id"]
    N4 --> N5

Data Flow: ${dataFlowName}
Description: ${dataFlowDescription || 'No description provided'}

Generate a comprehensive lineage diagram showing every attribute's path through the flow.`],
            ['human', `Flow Structure:
Nodes: {nodes}
Edges: {edges}

Format instructions:
{format_instructions}`]
        ]);

        const chain = prompt.pipe(model).pipe(outputParser);

        const lineage = await chain.invoke({
            nodes: JSON.stringify(nodes, null, 2),
            edges: JSON.stringify(edges, null, 2),
            format_instructions: outputParser.getFormatInstructions()
        });

        return {
            flowName: dataFlowName,
            mermaidDiagram: lineage.mermaidDiagram
        };

    } catch (error) {
        console.error(`Error generating lineage for ${dataFlowName}:`, error);
        return {
            flowName: dataFlowName,
            mermaidDiagram: 'graph LR\n    Error["Error generating lineage"]'
        };
    }
}

async function genNodeDescription(node, outputData) {
    // Create new model instance
    const model = createLLMModel(0.1, 2500);

    // Create prompt template
    const prompt = ChatPromptTemplate.fromMessages([
        ['system', 'You are a technical writer responsible for interpreting JSON data containing information about ETL operations, such as reading files from S3, running SQL queries, and creating output files. Given JSON data from the user (which includes the ETL node configuration and optionally a few sample ETL output records for context), your task is to generate a brief but insightful description of the ETL operations. This description is meant for someone who is not familiar with the ETL logic and should focus more on what the node is doing rather than the example output values. If no sample output values are provided, do not consider the sampleOutputData array when creating your description. The output description should be a paragraph that is limited to letters, digits, spaces, and basic punctuation (only these special chars are allowed: "\'!?:%,_.-). It should also be less than 5000 characters.'],
        ['human', 'Please generate a text description based on the following JSON data:\n\n{jsonData}']
    ]);

    // Create output parser
    const parser = new StringOutputParser();

    // Create chain
    const chain = prompt.pipe(model).pipe(parser);

    // Call the chain
    const response = await chain.invoke({
        jsonData: prepNodeJSONData(node, outputData)
    });

    // Return the validated response
    return response;
}

/**
 * Prepares the node data for generating the description.
 * @param {Object} node - The node configuration object.
 * @param {Array} outputData - The sample output data array.
 * @returns {string} - The stringified JSON data.
 */
function prepNodeJSONData(node, outputData = []) {
    // Create jsonData object to return
    const jsonData = {};

    // Set the node data
    jsonData.nodeConfig = {
        type: node.type,
        props: JSON.parse(JSON.stringify(node.props || {}))
    };

    // Delete superfluous properties
    delete jsonData.nodeConfig.props.validated;
    delete jsonData.nodeConfig.props.name;
    delete jsonData.nodeConfig.props.fileData;

    // Take 5 sample output records for context
    jsonData.sampleOutputData = outputData.slice(0, 5);

    // Stringify and return
    return JSON.stringify(jsonData);
}

/**
 * Generate an optimized agent prompt for a persona using LLM
 * @param {string} generationMode - The generation mode: 'simple', 'detailed', or 'custom'
 * @param {string} promptAction - The prompt action: 'new' or 'refine'
 * @param {string} existingPrompt - The existing prompt text (only used for 'refine' action)
 * @param {Object} context - Context object containing persona details
 * @returns {Promise<string>} Generated prompt text
 */
async function genPersonaPrompt(generationMode, promptAction, existingPrompt, context) {
    console.log(`[genPersonaPrompt] Generating persona prompt, mode: ${generationMode}, action: ${promptAction}`);
    
    const model = createLLMModel(0.3, 3000);
    
    // Mode-specific instructions
    const modeInstructions = {
        simple: 'Generate a concise, clear agent prompt (2-4 sentences) that describes the basic capabilities. Keep it straightforward and actionable.',
        detailed: 'Generate a comprehensive agent prompt (1-2 paragraphs) with detailed instructions, guidelines, and expectations. Include specific examples if helpful.',
        custom: 'Generate an agent prompt that incorporates the user\'s custom context while maintaining clarity and actionability. Balance their requirements with best practices.'
    };
    
    // Action-specific instructions
    const actionInstructions = {
        new: 'Create a new prompt from scratch based on the persona configuration.',
        refine: 'Improve and refine the existing prompt. Keep the core intent but enhance clarity, completeness, and effectiveness. Fix any issues or ambiguities.'
    };
    
    // Build tool groups description
    const toolsList = context.selectedToolGroups?.length > 0
        ? context.selectedToolGroups.map(g => `- ${g.name}: ${g.description || 'Various tools for data operations'}`).join('\n')
        : 'No tools selected';
    
    // System prompt
    const systemPrompt = `You are an expert at creating agent prompts for LLM-powered AI agents embedded in data pipelines.
Your task is to generate a clear, actionable prompt that will guide an AI agent.

The prompt should:
- Be clear and specific about what the agent should do
- Consider the available tools and their capabilities
- Align with the output mode (${context.outputMode})
- Be written in second person ("You are...", "Your task is...")
- Avoid overly technical jargon unless necessary
- Be practical and actionable
- Focus on the agent's role, responsibilities, and expected output

Generation mode: ${generationMode}
Mode instructions: ${modeInstructions[generationMode]}

Prompt action: ${promptAction}
Action instructions: ${actionInstructions[promptAction]}`;

    // Build human prompt
    let humanPrompt = '';
    
    if (promptAction === 'refine') {
        humanPrompt = `Refine and improve the following existing agent prompt:

--- EXISTING PROMPT ---
${existingPrompt || 'No existing prompt provided'}
--- END EXISTING PROMPT ---

Persona Context:
- Name: ${context.personaName || 'Unnamed Persona'}
- Description: ${context.description || 'Not provided'}
- Output Mode: ${context.outputMode}
- Download Format: ${context.downloadFormat || 'Default'}

Available Tools:
${toolsList}

${context.customContext ? `Additional Context:\n${context.customContext}\n\n` : ''}Improve this prompt to be more clear, complete, and effective. Keep the core intent but enhance it.
Output ONLY the refined prompt text (no explanations, metadata, or commentary):`;
    } else {
        humanPrompt = `Generate a new agent prompt for the following persona:

- Persona Name: ${context.personaName || 'Unnamed Persona'}
- Description: ${context.description || 'Not provided'}
- Output Mode: ${context.outputMode}
- Download Format: ${context.downloadFormat || 'Default'}

Available Tools:
${toolsList}

${context.customContext ? `Additional Context:\n${context.customContext}\n\n` : ''}Generate the prompt now (output ONLY the prompt text, no explanations or metadata):`;
    }

    const prompt = ChatPromptTemplate.fromMessages([
        ['system', systemPrompt],
        ['human', humanPrompt]
    ]);
    
    const parser = new StringOutputParser();
    const chain = prompt.pipe(model).pipe(parser);
    
    const response = await chain.invoke({});
    return response.trim();
}

module.exports = {
    genProjectDocumentation,
    genUserStories,
    analyzeSQLQuery,
    genFlowLineage,
    genNodeDescription,
    genPersonaPrompt
};