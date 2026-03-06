// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const fs = require('fs');
const path = require('path');
const { createReactAgent } = require('@langchain/langgraph/prebuilt');
const { MemorySaver } = require('@langchain/langgraph');

// Import interfaces
const aiInterface = require('../interfaces/AI_Interface');
const postgresInterface = require('../interfaces/PostgreSQL_Interface_VectorDB');
const mongoPersonas = require('../interfaces/MongoDB_Interface_Personas');
const fileStore = require('../interfaces/CloudPlatform_Interface_FileStore.js');

// Import utilities
const { createScopedToolSet, DEFAULT_TOOLS } = require('../agent/utils/tool-registry');
const { buildAgentNodePrompt } = require('../agent/prompts/agent-node-prompt');
const { validateAndCoerceOutput, renderStructuredDataAsMarkdown, renderStructuredDataAsXML } = require('../agent/utils/output-schema');
const { generatePDFFromMarkdown } = require('./ReportGenerationUtils.js');
const { contentToString } = require('../agent/utils/content-helpers');
const ExcelJS = require('exceljs');
const { marked } = require('marked');

// Load environment variables
require('dotenv').config();

/**
 * Removes agent commentary/preamble from content output
 * @param {string} content - Raw content from agent
 * @returns {string} Cleaned content
 */
function cleanAgentContent(content) {
    let cleaned = content.trim();
    
    // Remove common agent preambles and commentary
    // Match complete sentences that start with typical agent patterns
    const preamblePatterns = [
        // Enthusiastic acknowledgments: "Perfect!", "Great!", "Excellent!"
        /^(?:Perfect|Great|Excellent|Wonderful|Fantastic|Amazing|Sure|Absolutely|Certainly|Of course)[!.](?:\s+.+?[.!])*\s*$/gim,
        
        // Action announcements: "Now I'll...", "I'll...", "Let me..."
        /^(?:Now |Here's |Here is |Here are |I'll |I will |Let me |I'm going to |I've |I have |I am ).*?[.!]\s*$/gim,
        
        // Contextual intros: "Based on...", "Using...", "Following..."
        /^(?:Based on|Using|Following|According to|Given|Considering).*?[.!]\s*$/gim,
        
        // Understanding confirmations: "I understand...", "I see...", "Got it..."
        /^(?:I understand|I see|Got it|I can see|I notice|I've identified|I've found).*?[.!]\s*$/gim,
        
        // Multi-sentence preambles (up to 2 sentences before content)
        /^(?:(?:Perfect|Great|Excellent)[!.]\s+)?(?:Now |I'll |Let me |I'm going to |I will ).*?[.!]\s+(?:Here's|Here is|This).*?[.!]\s*$/gim,
        
        // Visual separator lines (============, %%%%%%%%%, ------------, etc.)
        /^[=\-%#*_]{10,}\s*$/gim
    ];
    
    for (const pattern of preamblePatterns) {
        cleaned = cleaned.replace(pattern, '');
    }
    
    // Remove excessive line breaks (more than 2 consecutive newlines)
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
    
    // Remove leading whitespace/newlines and trailing whitespace
    cleaned = cleaned.trim();
    
    return cleaned;
}

/**
 * Extracts and parses a JSON array from agent content.
 * Handles text before/after JSON, markdown code fences, etc.
 * @param {string} content - Raw content from agent
 * @returns {Array} Parsed JSON array
 * @throws {Error} If no valid JSON array can be extracted
 */
function parseJSONFromContent(content) {
    const trimmed = content.trim();

    // Strategy 1: Find first '[' and last ']'
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');

    if (firstBracket !== -1 && lastBracket > firstBracket) {
        const extracted = trimmed.substring(firstBracket, lastBracket + 1);
        try {
            const parsed = JSON.parse(extracted);
            if (Array.isArray(parsed)) return parsed;
        } catch { /* fall through */ }
    }

    // Strategy 2: Try markdown code fence extraction
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) {
        const parsed = JSON.parse(fenceMatch[1].trim());
        if (Array.isArray(parsed)) return parsed;
    }

    throw new Error('No JSON array found in response');
}

/**
 * Checks whether content contains a parseable JSON array (for tabular output validation).
 * @param {string} content - Raw content from agent
 * @returns {boolean} True if a JSON array can be extracted
 */
function isValidTabularOutput(content) {
    try {
        const trimmed = content.trim();
        const firstBracket = trimmed.indexOf('[');
        const lastBracket = trimmed.lastIndexOf(']');
        if (firstBracket === -1 || lastBracket <= firstBracket) return false;
        const extracted = trimmed.substring(firstBracket, lastBracket + 1);
        const parsed = JSON.parse(extracted);
        return Array.isArray(parsed);
    } catch {
        return false;
    }
}

// Shared vector DB client (lazily initialized)
let vectorDBClient = null;

// MCP client and tools (loaded from mcp-servers.json at startup)
let mcpClient = null;
let mcpTools = [];

/**
 * Initialize vector database connection for tool usage
 * @returns {Promise<Object>} Vector DB client
 */
async function initializeVectorDB() {
    if (!vectorDBClient) {
        vectorDBClient = await postgresInterface.initializeVectorDB();
    }
    return vectorDBClient;
}

/**
 * Initialize MCP client and load tools from configured MCP servers.
 * Reads server config from server/agent/mcp-servers.json.
 * Fails gracefully — if any server fails, agent nodes start with their scoped tools only.
 * @returns {Promise<void>}
 */
async function initializeMcpServers() {
    if (mcpClient) return;

    const configPath = path.join(__dirname, '../agent/mcp-servers.json');
    if (!fs.existsSync(configPath)) return;

    let config;
    try {
        const raw = fs.readFileSync(configPath, 'utf8');
        // Replace ${VAR_NAME} placeholders with environment variable values
        // e.g. ${MCP_SERVICE_HOST} resolves from process.env.MCP_SERVICE_HOST
        const resolved = raw.replace(/\$\{(\w+)\}/g, (match, varName) => {
            return process.env[varName] || match;
        });
        config = JSON.parse(resolved);
    } catch (err) {
        console.warn('Warning: Failed to parse mcp-servers.json:', err.message);
        return;
    }

    if (!config.servers || Object.keys(config.servers).length === 0) return;

    try {
        const { MultiServerMCPClient } = require('@langchain/mcp-adapters');
        mcpClient = new MultiServerMCPClient(config.servers);
        mcpTools = await mcpClient.getTools();
        // Bedrock requires all tool descriptions to be non-empty strings
        mcpTools.forEach(tool => {
            if (!tool.description) tool.description = tool.name;
        });
        console.log(`[AgentNode] Loaded ${mcpTools.length} tool(s) from MCP servers`);
    } catch (err) {
        console.warn('[AgentNode] Warning: MCP server initialization failed:', err.message);
        mcpTools = [];
    }
}

/**
 * Executes an agent node using a scoped LangGraph agent based on persona configuration.
 *
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @param {string} dataFlowName - Data flow name
 * @param {Object} node - The agent node
 * @param {Object} inputData - Data from connected upstream nodes
 * @returns {Promise<Object>} Execution result
 */
async function executeAgentNode(projectName, projectVersion, dataFlowName, node, inputData = {}) {
    try {
        const {
            alias,
            personaId,
            personaName,
            outputMode,
            downloadFormat,
            cachedPDF
        } = node.props;

        const isTabular = outputMode === 'tabular';
        const effectiveFormat = downloadFormat || (isTabular ? 'csv' : 'pdf');

        // Check for cached result first (all formats)
        if (cachedPDF && (cachedPDF.filePath || cachedPDF.fileName)) {
            const cachedResult = await tryGetCachedResult(cachedPDF, node, alias, effectiveFormat, isTabular, projectName, projectVersion, dataFlowName);
            if (cachedResult) return cachedResult;
        }

        // Load persona definition
        let persona;
        if (personaId) {
            persona = await mongoPersonas.getPersonaById(personaId);
            if (!persona) {
                throw new Error('The selected persona no longer exists. It may have been deleted. Please reconfigure the agent node with a valid persona.');
            }
        } else {
            throw new Error('No persona selected. Please configure a persona for this agent node.');
        }

        // Gather upstream data context
        const sourceData = [];
        for (const nodeId in inputData) {
            const nodeResult = inputData[nodeId];
            if (!nodeResult || !nodeResult.data || !Array.isArray(nodeResult.data) || nodeResult.data.length === 0) {
                continue;
            }
            const maxSampleRows = 100;
            const sampleData = nodeResult.data.slice(0, maxSampleRows);

            sourceData.push({
                nodeId: nodeId,
                nodeName: nodeResult.nodeId || nodeId,
                nodeAlias: nodeResult.alias || nodeId,
                rowCount: nodeResult.data.length,
                headers: nodeResult.headers || Object.keys(nodeResult.data[0] || {}),
                sampleRows: sampleData,
                truncated: (nodeResult.data.length > maxSampleRows)
            });
        }

        // Initialize vector DB and MCP servers for tools that need them
        const vdbClient = await initializeVectorDB();
        await initializeMcpServers();

        // Merge core tools into persona's selected tools (ensures core tools are always available)
        const personaToolNames = new Set(persona.selectedTools.map(t => t.toolName));
        const mergedTools = [...persona.selectedTools];
        for (const defaultTool of DEFAULT_TOOLS) {
            if (!personaToolNames.has(defaultTool)) {
                mergedTools.push({ toolName: defaultTool });
            }
        }

        // Create scoped tool set based on merged tools, then append any MCP server tools
        const tools = [...createScopedToolSet(mergedTools, vdbClient), ...mcpTools];

        if (tools.length === 0) {
            throw new Error('No valid tools could be created from persona configuration.');
        }

        // Build the system prompt
        const outputFields = persona.outputFields || [];
        const systemPrompt = buildAgentNodePrompt(
            mergedTools,
            persona.outputMode,
            persona.downloadFormat,
            sourceData,
            outputFields
        );

        // Create a scoped agent using the LangGraph v1 API
        const temperature = Number(process.env.AI_AGENT_TEMPERATURE || 0.0);
        const maxTokens = Number(process.env.AI_AGENT_MAX_TOKENS || 64000);
        const model = aiInterface.createLLMModel(temperature, maxTokens, persona.llmModel);
        const checkpointer = new MemorySaver();

        const scopedAgent = createReactAgent({
            llm: model,
            tools,
            checkpointer,
            // Use messageModifier to inject context dynamically (same as main chat agent)
            messageModifier: (messages, config) => {
                // Build dynamic context from config
                const contextParts = [];
                if (config?.configurable?.project_name && config?.configurable?.project_version) {
                    contextParts.push(`Project: ${config.configurable.project_name} (v${config.configurable.project_version})`);
                }
                if (config?.configurable?.data_flow_name) {
                    contextParts.push(`Data Flow: ${config.configurable.data_flow_name}`);
                }

                const systemMessages = [
                    {
                        type: "system",
                        content: systemPrompt,
                        cache_control: { type: "ephemeral" }  // Cache base prompt
                    }
                ];

                // Add context as second system message (not cached, dynamically injected)
                if (contextParts.length > 0) {
                    systemMessages.push({
                        type: "system",
                        content: `**Current Session Context:**\n${contextParts.join(' | ')}`
                    });
                }

                return [...systemMessages, ...messages];
            }
        });

        // Build the user message from persona prompt
        const userMessage = persona.userPrompt;

        const recursionLimit = Number(process.env.AI_AGENT_RECURSION_LIMIT || 100);

        const config = {
            configurable: {
                thread_id: `agent-node-${node.id}-${Date.now()}`,
                project_name: projectName,
                project_version: projectVersion,
                data_flow_name: dataFlowName
            },
            recursionLimit
        };

        // Merge per-tool config overrides into configurable
        for (const { toolName, config: toolConfig } of persona.selectedTools) {
            if (toolConfig && Object.keys(toolConfig).length > 0) {
                Object.assign(config.configurable, toolConfig);
            }
        }

        const input = {
            messages: [{ role: 'user', content: userMessage }]
        };

        console.log(`[Agent Node] Executing agent for persona "${persona.personaName}" with ${tools.length} tools (recursionLimit: ${recursionLimit})`);

        // Stream the agent execution and collect ALL messages (mirroring agent.js approach)
        const allMessages = [];
        // Capture thinking steps (tool calls + intermediate reasoning) for frontend display
        const thinkingSteps = [];
        const stream = await scopedAgent.stream(input, config);

        for await (const chunk of stream) {
            if (chunk.agent) {
                const agentMessages = chunk.agent.messages;
                if (agentMessages && agentMessages.length > 0) {
                    for (const msg of agentMessages) {
                        allMessages.push(msg);

                        // Log tool calls for observability and capture thinking steps
                        if (msg._getType() === 'ai' && msg.tool_calls && msg.tool_calls.length > 0) {
                            // Capture intermediate reasoning text (content that precedes tool calls)
                            const intermediateContent = contentToString(msg.content);
                            if (intermediateContent) {
                                thinkingSteps.push({
                                    type: 'token',
                                    content: intermediateContent,
                                    status: 'complete',
                                    timestamp: new Date().toISOString()
                                });
                            }

                            for (const toolCall of msg.tool_calls) {
                                console.log(`[Agent Node] Tool call: ${toolCall.name}`);
                                thinkingSteps.push({
                                    type: 'tool_start',
                                    tool: toolCall.name,
                                    args: toolCall.args,
                                    status: 'active',
                                    timestamp: new Date().toISOString()
                                });
                            }
                        }
                    }
                }
            } else if (chunk.tools) {
                const toolMessages = chunk.tools.messages;
                if (toolMessages && toolMessages.length > 0) {
                    for (const msg of toolMessages) {
                        allMessages.push(msg);

                        // Mark matching tool_start step as complete
                        if (msg._getType() === 'tool') {
                            for (let i = thinkingSteps.length - 1; i >= 0; i--) {
                                if (thinkingSteps[i].type === 'tool_start' && thinkingSteps[i].tool === msg.name && thinkingSteps[i].status === 'active') {
                                    thinkingSteps[i].status = 'complete';
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }

        // Ensure all remaining steps are marked complete
        for (const step of thinkingSteps) {
            if (step.status === 'active') step.status = 'complete';
        }

        // Extract the final AI response — the last AI message that has content
        // but is NOT an intermediate "thinking" step (i.e., has no pending tool_calls)
        let finalContent = '';
        for (let i = allMessages.length - 1; i >= 0; i--) {
            const msg = allMessages[i];
            if (msg._getType() === 'ai' && msg.content) {
                const hasToolCalls = msg.tool_calls && msg.tool_calls.length > 0;
                if (!hasToolCalls) {
                    finalContent = contentToString(msg.content);
                    break;
                }
            }
        }

        // Fallback: if no clean final message found (e.g., recursion limit hit while agent
        // was still calling tools), use the last AI message with content regardless
        if (!finalContent) {
            for (let i = allMessages.length - 1; i >= 0; i--) {
                const msg = allMessages[i];
                if (msg._getType() === 'ai' && msg.content) {
                    finalContent = contentToString(msg.content);
                    console.warn('[Agent Node] Warning: Agent may have hit recursion limit. Using last available AI message as output.');
                    break;
                }
            }
        }

        if (!finalContent) {
            throw new Error('Agent did not produce any output.');
        }

        console.log(`[Agent Node] Agent finished. Total messages: ${allMessages.length}, Output length: ${finalContent.length} chars`);

        // Validate output format compliance for tabular mode and auto-retry if needed
        if (isTabular && !isValidTabularOutput(finalContent)) {
            console.log('[Agent Node] Output format non-compliant for tabular mode. Sending correction request...');

            const correctionInput = {
                messages: [{
                    role: 'user',
                    content: 'SYSTEM ERROR: Your previous response could not be parsed. You MUST respond with ONLY a raw JSON array of objects. No text, no explanation, no greeting, no markdown fences. Just the JSON array starting with [ and ending with ]. If you cannot produce tabular data from the previous request, wrap your answer in a single-row JSON array like: [{"result": "your answer here"}]. Respond now with ONLY the JSON array.'
                }]
            };

            try {
                const retryStream = await scopedAgent.stream(correctionInput, config);
                let retryContent = '';

                for await (const chunk of retryStream) {
                    if (chunk.agent) {
                        const msgs = chunk.agent.messages;
                        if (msgs) {
                            for (const msg of msgs) {
                                allMessages.push(msg);

                                // Capture retry thinking steps
                                if (msg._getType() === 'ai' && msg.tool_calls && msg.tool_calls.length > 0) {
                                    for (const toolCall of msg.tool_calls) {
                                        thinkingSteps.push({
                                            type: 'tool_start',
                                            tool: toolCall.name,
                                            args: toolCall.args,
                                            status: 'active',
                                            timestamp: new Date().toISOString()
                                        });
                                    }
                                }

                                if (msg._getType() === 'ai' && msg.content) {
                                    const hasToolCalls = msg.tool_calls && msg.tool_calls.length > 0;
                                    if (!hasToolCalls) {
                                        retryContent = contentToString(msg.content);
                                    }
                                }
                            }
                        }
                    } else if (chunk.tools) {
                        const toolMsgs = chunk.tools.messages;
                        if (toolMsgs) {
                            for (const msg of toolMsgs) {
                                allMessages.push(msg);
                                if (msg._getType() === 'tool') {
                                    for (let i = thinkingSteps.length - 1; i >= 0; i--) {
                                        if (thinkingSteps[i].type === 'tool_start' && thinkingSteps[i].tool === msg.name && thinkingSteps[i].status === 'active') {
                                            thinkingSteps[i].status = 'complete';
                                            break;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (retryContent && isValidTabularOutput(retryContent)) {
                    console.log('[Agent Node] Retry produced valid tabular output.');
                    finalContent = retryContent;
                } else {
                    console.warn('[Agent Node] Retry also failed to produce valid tabular output. Will attempt to parse original output.');
                }
            } catch (retryError) {
                console.warn('[Agent Node] Retry stream failed:', retryError.message);
            }
        }

        // Process the output based on outputMode and downloadFormat
        const fileOpts = { projectName, projectVersion, dataFlowName, alias };

        if (isTabular) {
            if (effectiveFormat === 'xlsx') {
                return await processXlsxOutput(finalContent, node, alias, personaName, sourceData, fileOpts, outputFields, thinkingSteps);
            } else {
                return await processTabularOutput(finalContent, node, alias, effectiveFormat, personaName, sourceData, fileOpts, outputFields, thinkingSteps);
            }
        } else if (effectiveFormat === 'pdf') {
            return await processPDFOutput(finalContent, node, alias, personaName, sourceData, fileOpts, outputFields, thinkingSteps);
        } else if (effectiveFormat === 'docx') {
            return await processDocxOutput(finalContent, node, alias, personaName, sourceData, fileOpts, outputFields, thinkingSteps);
        } else if (effectiveFormat === 'xml') {
            return await processXMLOutput(finalContent, node, alias, personaName, sourceData, fileOpts, outputFields, thinkingSteps);
        } else {
            throw new Error(`Unsupported output format: ${effectiveFormat}`);
        }

    } catch (error) {
        console.error('[Agent Node] Error executing agent:', error);
        throw new Error(`Agent execution failed: ${error.message}`);
    }
}

/**
 * Processes tabular output from the agent (CSV, parquet, SQL)
 */
async function processTabularOutput(content, node, alias, downloadFormat, personaName, sourceData, fileOpts, outputFields = [], thinkingSteps = []) {
    // Parse JSON array from agent response
    let rows;
    try {
        const trimmed = content.trim();
        
        // Strategy 1: Find first '[' and last ']' — handles text before/after JSON (most common case)
        const firstBracket = trimmed.indexOf('[');
        const lastBracket = trimmed.lastIndexOf(']');
        
        if (firstBracket !== -1 && lastBracket > firstBracket) {
            const extracted = trimmed.substring(firstBracket, lastBracket + 1);
            try {
                rows = JSON.parse(extracted);
            } catch (parseErr) {
                // Strategy 2: Try markdown code fence extraction
                const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
                if (fenceMatch) {
                    rows = JSON.parse(fenceMatch[1].trim());
                } else {
                    throw parseErr;
                }
            }
        } else {
            throw new Error('No JSON array found in response');
        }

        if (!Array.isArray(rows)) {
            throw new Error('Agent output is not a JSON array');
        }
    } catch (parseError) {
        console.error('[Agent Node] Failed to parse tabular output:', parseError.message);
        
        // Check if agent is reporting missing tools
        const lowerContent = content.toLowerCase();
        const missingToolsIndicators = [
            "don't have access to",
            "missing tools",
            "need access to",
            "require the following tools",
            "without these tools",
            "tools are not available",
            "persona doesn't have",
            "search_qna_documents",
            "answer_qna_question"
        ];
        
        const isMissingTools = missingToolsIndicators.some(indicator => 
            lowerContent.includes(indicator)
        );
        
        if (isMissingTools) {
            // Return structured error response for missing tools
            throw new Error(`[Node Execution Error] Agent is missing required tools to complete this task.\n\n${content.substring(0, 800)}`);
        }
        
        throw new Error(`Agent returned invalid tabular data. Expected a JSON array of objects.\n\nRaw output preview: ${content.substring(0, 500)}`);
    }

    if (rows.length === 0) {
        const emptyHeaders = outputFields.length > 0 ? outputFields.map(f => f.fieldName) : [];
        return {
            nodeId: node.id,
            alias: alias || 'Agent Output',
            success: true,
            outputMode: 'tabular',
            downloadFormat,
            isTabularOutput: true,
            data: [],
            headers: emptyHeaders,
            personaName,
            thinkingSteps
        };
    }

    // Apply output schema validation and coercion if outputFields are defined
    if (outputFields.length > 0) {
        const { rows: coercedRows, warnings } = validateAndCoerceOutput(rows, outputFields);
        rows = coercedRows;
    }

    const headers = outputFields.length > 0 ? outputFields.map(f => f.fieldName) : Object.keys(rows[0]);

    // Save output locally and upload to filestore
    const { filePath, fileName, fileSize } = await saveOutputFile(rows, headers, downloadFormat, fileOpts, node.id);

    return {
        nodeId: node.id,
        alias: alias || 'Agent Output',
        success: true,
        outputMode: 'tabular',
        downloadFormat,
        isTabularOutput: true,
        data: rows,
        headers: headers,
        personaName,
        sourceNodesCount: sourceData.length,
        filePath,
        fileName,
        fileSize,
        thinkingSteps
    };
}

/**
 * Processes PDF output from the agent
 */
async function processPDFOutput(markdownContent, node, alias, personaName, sourceData, fileOpts, outputFields = [], thinkingSteps = []) {
    const { projectName, projectVersion, dataFlowName, alias: nodeAlias } = fileOpts;

    console.log('[Agent Node] Converting Markdown to PDF...');

    let contentForPDF;

    // If output fields are defined, parse JSON and render as Markdown
    if (outputFields.length > 0) {
        try {
            const parsed = parseJSONFromContent(markdownContent);
            if (Array.isArray(parsed)) {
                const { rows } = validateAndCoerceOutput(parsed, outputFields);
                contentForPDF = renderStructuredDataAsMarkdown(rows, outputFields, alias || 'Agent Output');
            } else {
                // Fallback: treat as regular markdown
                contentForPDF = cleanAgentContent(markdownContent);
            }
        } catch {
            // Fallback: treat as regular markdown if JSON parse fails
            contentForPDF = cleanAgentContent(markdownContent);
        }
    } else {
        // Clean agent commentary from content
        contentForPDF = cleanAgentContent(markdownContent);
    }
    
    const pdfBuffer = await generatePDFFromMarkdown(contentForPDF, projectName, projectVersion, dataFlowName, alias);

    let baseFileName = nodeAlias || 'agent_output';
    if (baseFileName.toLowerCase().endsWith('.pdf')) {
        baseFileName = baseFileName.slice(0, -4);
    }
    const finalFileName = baseFileName + '.pdf';

    // Save PDF locally and upload to filestore
    const filePath = await saveLocalFile(pdfBuffer, finalFileName, fileOpts, node.id);

    return {
        nodeId: node.id,
        alias: alias || 'Agent Output',
        success: true,
        outputMode: 'document',
        downloadFormat: 'pdf',
        isTabularOutput: false,
        fileName: finalFileName,
        filePath: filePath,
        fileSize: pdfBuffer.length,
        sourceNodesCount: sourceData.length,
        data: [{
            status: 'Agent Output Generated (PDF)',
            fileName: finalFileName,
            fileSize: `${(pdfBuffer.length / 1024).toFixed(2)} KB`,
            sourceNodes: sourceData.map(s => s.nodeAlias).join(', '),
            personaName
        }],
        headers: ['status', 'fileName', 'fileSize', 'sourceNodes', 'personaName'],
        pdfBuffer: pdfBuffer.toString('base64'),
        personaName,
        thinkingSteps
    };
}

/**
 * Processes DOCX output from the agent (Markdown → DOCX)
 */
async function processDocxOutput(markdownContent, node, alias, personaName, sourceData, fileOpts, outputFields = [], thinkingSteps = []) {
    const { projectName, projectVersion, dataFlowName } = fileOpts;

    console.log('[Agent Node] Converting Markdown to DOCX...');

    let contentForDocx;

    // If output fields are defined, parse JSON and render as Markdown
    if (outputFields.length > 0) {
        try {
            const parsed = parseJSONFromContent(markdownContent);
            if (Array.isArray(parsed)) {
                const { rows } = validateAndCoerceOutput(parsed, outputFields);
                contentForDocx = renderStructuredDataAsMarkdown(rows, outputFields, alias || 'Agent Output');
            } else {
                contentForDocx = cleanAgentContent(markdownContent);
            }
        } catch {
            contentForDocx = cleanAgentContent(markdownContent);
        }
    } else {
        // Clean agent commentary from content
        contentForDocx = cleanAgentContent(markdownContent);
    }
    
    // Convert Markdown → HTML → DOCX
    const htmlContent = marked(contentForDocx);
    const HTMLtoDOCX = (await import('html-to-docx')).default;
    const docxBuffer = await HTMLtoDOCX(htmlContent, null, {
        table: { row: { cantSplit: true } },
        footer: true,
        pageNumber: true
    });

    let baseFileName = fileOpts.alias || 'agent_output';
    if (baseFileName.toLowerCase().endsWith('.docx')) {
        baseFileName = baseFileName.slice(0, -5);
    }
    const finalFileName = baseFileName + '.docx';

    // Save DOCX file locally and upload to filestore
    const filePath = await saveLocalFile(Buffer.from(docxBuffer), finalFileName, fileOpts, node.id);

    return {
        nodeId: node.id,
        alias: alias || 'Agent Output',
        success: true,
        outputMode: 'document',
        downloadFormat: 'docx',
        isTabularOutput: false,
        fileName: finalFileName,
        filePath: filePath,
        fileSize: docxBuffer.byteLength,
        sourceNodesCount: sourceData.length,
        data: [{
            status: 'Agent Output Generated (DOCX)',
            fileName: finalFileName,
            fileSize: `${(docxBuffer.byteLength / 1024).toFixed(2)} KB`,
            sourceNodes: sourceData.map(s => s.nodeAlias).join(', '),
            personaName
        }],
        headers: ['status', 'fileName', 'fileSize', 'sourceNodes', 'personaName'],
        docxBuffer: Buffer.from(docxBuffer).toString('base64'),
        personaName,
        thinkingSteps
    };
}

/**
 * Processes XLSX output from the agent (JSON → Excel workbook)
 */
async function processXlsxOutput(content, node, alias, personaName, sourceData, fileOpts, outputFields = [], thinkingSteps = []) {
    // Parse JSON array from agent response
    let rows;
    try {
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
        rows = JSON.parse(jsonStr);

        if (!Array.isArray(rows)) {
            throw new Error('Agent output is not a JSON array');
        }
    } catch (parseError) {
        console.error('[Agent Node] Failed to parse tabular output for XLSX:', parseError.message);
        
        // Check if agent is reporting missing tools
        const lowerContent = content.toLowerCase();
        const missingToolsIndicators = [
            "don't have access to",
            "missing tools",
            "need access to",
            "require the following tools",
            "without these tools",
            "tools are not available",
            "persona doesn't have",
            "search_qna_documents",
            "answer_qna_question"
        ];
        
        const isMissingTools = missingToolsIndicators.some(indicator => 
            lowerContent.includes(indicator)
        );
        
        if (isMissingTools) {
            // Return structured error response for missing tools
            throw new Error(`[Node Execution Error] Agent is missing required tools to complete this task.\n\n${content.substring(0, 800)}`);
        }
        
        throw new Error(`Agent returned invalid tabular data for XLSX. Expected a JSON array of objects.\n\nRaw output preview: ${content.substring(0, 500)}`);
    }

    const headers = rows.length > 0
        ? (outputFields.length > 0 ? outputFields.map(f => f.fieldName) : Object.keys(rows[0]))
        : [];

    // Apply output schema validation and coercion if outputFields are defined
    if (outputFields.length > 0 && rows.length > 0) {
        const { rows: coercedRows } = validateAndCoerceOutput(rows, outputFields);
        rows = coercedRows;
    }

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Agent Output');

    if (headers.length > 0) {
        worksheet.columns = headers.map(h => ({ header: h, key: h, width: 20 }));
        rows.forEach(row => worksheet.addRow(row));
        // Style header row
        worksheet.getRow(1).font = { bold: true };
    }

    const xlsxBuffer = await workbook.xlsx.writeBuffer();

    let baseFileName = fileOpts.alias || 'agent_output';
    if (baseFileName.toLowerCase().endsWith('.xlsx')) {
        baseFileName = baseFileName.slice(0, -5);
    }
    const finalFileName = baseFileName + '.xlsx';

    // Save XLSX file locally and upload to filestore
    const filePath = await saveLocalFile(Buffer.from(xlsxBuffer), finalFileName, fileOpts, node.id);

    return {
        nodeId: node.id,
        alias: alias || 'Agent Output',
        success: true,
        outputMode: 'tabular',
        downloadFormat: 'xlsx',
        isTabularOutput: true,
        data: rows,
        headers: headers,
        personaName,
        sourceNodesCount: sourceData.length,
        xlsxBuffer: Buffer.from(xlsxBuffer).toString('base64'),
        fileName: finalFileName,
        filePath: filePath,
        fileSize: xlsxBuffer.length,
        thinkingSteps
    };
}

/**
 * Processes XML output from the agent
 */
async function processXMLOutput(content, node, alias, personaName, sourceData, fileOpts, outputFields = [], thinkingSteps = []) {
    let xmlContent;

    // If output fields are defined, parse JSON and render as XML
    if (outputFields.length > 0) {
        try {
            const parsed = parseJSONFromContent(content);
            if (Array.isArray(parsed)) {
                const { rows } = validateAndCoerceOutput(parsed, outputFields);
                xmlContent = renderStructuredDataAsXML(rows, outputFields, alias || 'agent-output');
            } else {
                // Fallback to raw content
                xmlContent = cleanAgentContent(content);
                const xmlMatch = xmlContent.match(/```(?:xml)?\s*([\s\S]*?)```/);
                if (xmlMatch) xmlContent = xmlMatch[1].trim();
            }
        } catch {
            // Fallback to raw XML content
            xmlContent = cleanAgentContent(content);
            const xmlMatch = xmlContent.match(/```(?:xml)?\s*([\s\S]*?)```/);
            if (xmlMatch) xmlContent = xmlMatch[1].trim();
        }
    } else {
        // Clean agent commentary from content
        xmlContent = cleanAgentContent(content);
        
        // Clean up - remove any markdown code fences
        const xmlMatch = xmlContent.match(/```(?:xml)?\s*([\s\S]*?)```/);
        if (xmlMatch) {
            xmlContent = xmlMatch[1].trim();
        }
    }

    // Basic XML validation
    if (!xmlContent.includes('<') || !xmlContent.includes('>')) {
        throw new Error('Agent output does not appear to be valid XML.');
    }

    const xmlBuffer = Buffer.from(xmlContent, 'utf-8');

    // Save XML file locally
    let baseFileName = fileOpts.alias || 'agent_output';
    if (baseFileName.toLowerCase().endsWith('.xml')) {
        baseFileName = baseFileName.slice(0, -4);
    }
    const finalFileName = baseFileName + '.xml';

    const filePath = await saveLocalFile(xmlBuffer, finalFileName, fileOpts, node.id);

    return {
        nodeId: node.id,
        alias: alias || 'Agent Output',
        success: true,
        outputMode: 'document',
        downloadFormat: 'xml',
        isTabularOutput: false,
        fileName: finalFileName,
        filePath: filePath,
        fileSize: xmlBuffer.length,
        sourceNodesCount: sourceData.length,
        data: [{
            status: 'Agent Output Generated (XML)',
            fileName: finalFileName,
            fileSize: `${(xmlBuffer.length / 1024).toFixed(2)} KB`,
            sourceNodes: sourceData.map(s => s.nodeAlias).join(', '),
            personaName
        }],
        headers: ['status', 'fileName', 'fileSize', 'sourceNodes', 'personaName'],
        xmlContent: xmlContent, // Raw XML for frontend viewer
        personaName,
        thinkingSteps
    };
}

/**
 * Saves a file buffer to the local downloads directory and uploads to filestore (S3/ADLS)
 */
async function saveLocalFile(buffer, finalFileName, fileOpts, nodeId) {
    const downloadsDir = path.join(__dirname, '..', 'downloads', fileOpts.projectName, fileOpts.projectVersion, fileOpts.dataFlowName);
    if (!fs.existsSync(downloadsDir)) fs.mkdirSync(downloadsDir, { recursive: true });
    const localPath = path.join(downloadsDir, finalFileName);
    fs.writeFileSync(localPath, buffer);

    // Upload to filestore (S3/ADLS) so downloads work correctly
    if (nodeId) {
        try {
            await fileStore.createFile(
                fileOpts.projectName,
                fileOpts.projectVersion,
                fileOpts.dataFlowName,
                nodeId,
                finalFileName,
                localPath
            );
            console.log(`[Agent Node] Uploaded ${finalFileName} to filestore for node ${nodeId}`);
        } catch (storeError) {
            console.error(`[Agent Node] Failed to upload ${finalFileName} to filestore: ${storeError.message}`);
        }
    }

    // Return filestore path reference (not local server path)
    return `filestore/${fileOpts.projectName}/${fileOpts.projectVersion}/${fileOpts.dataFlowName}/${nodeId}/${finalFileName}`;
}

/**
 * Saves tabular output to a file (CSV, JSON, SQL, or Parquet)
 */
async function saveOutputFile(rows, headers, downloadFormat, fileOpts, nodeId) {
    let baseFileName = fileOpts.alias || 'agent_output';
    const extMap = { parquet: '.parquet', sql: '.sql', json: '.json' };
    const ext = extMap[downloadFormat] || '.csv';

    if (baseFileName.toLowerCase().endsWith(ext)) {
        baseFileName = baseFileName.slice(0, -ext.length);
    }
    const finalFileName = baseFileName + ext;

    let content;
    if (downloadFormat === 'json') {
        // JSON array format
        content = JSON.stringify(rows, null, 2);
    } else if (downloadFormat === 'sql') {
        // Generate SQL INSERT statements
        const tableName = baseFileName.replace(/[^a-zA-Z0-9_]/g, '_');
        const inserts = rows.map(row => {
            const values = headers.map(h => {
                const val = row[h];
                if (val === null || val === undefined) return 'NULL';
                if (typeof val === 'number') return val;
                return `'${String(val).replace(/'/g, "''")}'`;
            });
            return `INSERT INTO ${tableName} (${headers.join(', ')}) VALUES (${values.join(', ')});`;
        });
        content = inserts.join('\n');
    } else {
        // CSV format
        const csvHeader = headers.join(',');
        const csvRows = rows.map(row =>
            headers.map(h => {
                const val = row[h];
                if (val === null || val === undefined) return '';
                let str = String(val);
                // Replace commas with semicolons to prevent CSV structure issues
                str = str.replace(/,/g, ';');
                // Still handle quotes and newlines
                return str.includes('"') || str.includes('\n')
                    ? `"${str.replace(/"/g, '""')}"` : str;
            }).join(',')
        );
        content = [csvHeader, ...csvRows].join('\n');
    }

    const buffer = Buffer.from(content, 'utf-8');
    const filePath = await saveLocalFile(buffer, finalFileName, fileOpts, nodeId);
    
    return {
        filePath,
        fileName: finalFileName,
        fileSize: buffer.length
    };
}

/**
 * Attempts to retrieve a cached result for any file format.
 * Reads from S3/ADLS filestore first (persistent across sessions/users),
 * falls back to local filesystem if filestore read fails.
 */
async function tryGetCachedResult(cachedOutput, node, alias, format, isTabular, projectName, projectVersion, dataFlowName) {
    if (!cachedOutput || (!cachedOutput.filePath && !cachedOutput.fileName)) return null;

    // Determine the fileName to look up in filestore
    const fileName = cachedOutput.fileName || path.basename(cachedOutput.filePath);
    const filestorePath = `filestore/${projectName}/${projectVersion}/${dataFlowName}/${node.id}/${fileName}`;
    console.log(`[Agent Node] Checking for cached ${format.toUpperCase()} in filestore: ${filestorePath}`);

    let fileBuffer;
    try {
        // Primary: read from filestore (S3/ADLS) — persists across sessions and users
        fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, node.id, fileName);
        console.log(`[Agent Node] Using cached ${format.toUpperCase()} from filestore for node ${node.id}`);
    } catch (filestoreErr) {
        console.log(`[Agent Node] Filestore cache miss for ${fileName}: ${filestoreErr.message}`);
        // Fallback: try local filesystem (for backward compatibility)
        try {
            const localDownloadsPath = path.join(__dirname, '..', 'downloads', projectName, projectVersion, dataFlowName, fileName);
            if (fs.existsSync(localDownloadsPath)) {
                fileBuffer = fs.readFileSync(localDownloadsPath);
                console.log(`[Agent Node] Using cached ${format.toUpperCase()} from local path: ${localDownloadsPath}`);
            }
        } catch (localErr) {
            console.log(`[Agent Node] Local cache also unavailable: ${localErr.message}`);
        }
    }

    if (!fileBuffer) {
        console.log(`[Agent Node] No cached file found, re-executing...`);
        return null;
    }

    try {

        // Handle tabular formats (CSV, SQL, Parquet, XLSX)
        if (isTabular) {
            let rows = [];
            let headers = [];

            if (format === 'xlsx') {
                // Parse XLSX from cache
                const workbook = new ExcelJS.Workbook();
                await workbook.xlsx.load(fileBuffer);
                const worksheet = workbook.worksheets[0];
                
                if (worksheet && worksheet.rowCount > 0) {
                    const headerRow = worksheet.getRow(1);
                    headers = headerRow.values.slice(1); // Skip first empty cell
                    
                    worksheet.eachRow((row, rowNumber) => {
                        if (rowNumber > 1) { // Skip header
                            const rowData = {};
                            row.eachCell((cell, colNumber) => {
                                if (colNumber <= headers.length) {
                                    rowData[headers[colNumber - 1]] = cell.value;
                                }
                            });
                            rows.push(rowData);
                        }
                    });
                }

                return {
                    nodeId: node.id,
                    alias: alias || 'Agent Output',
                    success: true,
                    outputMode: 'tabular',
                    downloadFormat: format,
                    isTabularOutput: true,
                    data: rows,
                    headers: headers,
                    personaName: cachedOutput.personaName,
                    sourceNodesCount: 0,
                    xlsxBuffer: fileBuffer.toString('base64'),
                    fileName: fileName,
                    filePath: filestorePath,
                    usedCache: true
                };
            } else {
                // For CSV, JSON, SQL, Parquet - parse the file content
                const content = fileBuffer.toString('utf-8');
                
                if (format === 'json') {
                    // Parse JSON array
                    const parsed = JSON.parse(content);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        rows = parsed;
                        headers = Object.keys(parsed[0]);
                    }
                } else if (format === 'csv' || !format) {
                    // Parse CSV
                    const lines = content.split('\n').filter(line => line.trim());
                    if (lines.length > 0) {
                        headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
                        
                        for (let i = 1; i < lines.length; i++) {
                            const values = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
                            const row = {};
                            headers.forEach((header, idx) => {
                                row[header] = values[idx] || null;
                            });
                            rows.push(row);
                        }
                    }
                }

                return {
                    nodeId: node.id,
                    alias: alias || 'Agent Output',
                    success: true,
                    outputMode: 'tabular',
                    downloadFormat: format,
                    isTabularOutput: true,
                    data: rows,
                    headers: headers,
                    personaName: cachedOutput.personaName,
                    sourceNodesCount: 0,
                    fileName: fileName,
                    filePath: filestorePath,
                    usedCache: true
                };
            }
        }

        // Handle document formats (PDF, DOCX, XML)
        const outputMode = format === 'xml' ? 'document' : 'document';
        
        if (format === 'xml') {
            return {
                nodeId: node.id,
                alias: alias || 'Agent Output',
                success: true,
                outputMode: 'document',
                downloadFormat: format,
                isTabularOutput: false,
                fileName: fileName,
                filePath: filestorePath,
                fileSize: cachedOutput.fileSize || fileBuffer.length,
                sourceNodesCount: 0,
                data: [{
                    status: 'Agent Output Retrieved from Cache',
                    fileName: fileName,
                    fileSize: `${((cachedOutput.fileSize || fileBuffer.length) / 1024).toFixed(2)} KB`,
                    cachedAt: cachedOutput.cachedAt,
                    filePath: filestorePath
                }],
                headers: ['status', 'fileName', 'fileSize', 'cachedAt', 'filePath'],
                xmlContent: fileBuffer.toString('utf-8'),
                personaName: cachedOutput.personaName,
                usedCache: true
            };
        } else {
            // PDF or DOCX
            const bufferKey = format === 'docx' ? 'docxBuffer' : 'pdfBuffer';
            return {
                nodeId: node.id,
                alias: alias || 'Agent Output',
                success: true,
                outputMode: 'document',
                downloadFormat: format,
                isTabularOutput: false,
                fileName: fileName,
                filePath: filestorePath,
                fileSize: cachedOutput.fileSize || fileBuffer.length,
                sourceNodesCount: 0,
                data: [{
                    status: 'Agent Output Retrieved from Cache',
                    fileName: fileName,
                    fileSize: `${((cachedOutput.fileSize || fileBuffer.length) / 1024).toFixed(2)} KB`,
                    cachedAt: cachedOutput.cachedAt,
                    filePath: filestorePath
                }],
                headers: ['status', 'fileName', 'fileSize', 'cachedAt', 'filePath'],
                [bufferKey]: fileBuffer.toString('base64'),
                personaName: cachedOutput.personaName,
                usedCache: true
            };
        }

    } catch (cacheError) {
        console.log(`[Agent Node] Error reading cached file: ${cacheError.message}, re-executing...`);
        return null;
    }
}

module.exports = {
    executeAgentNode
};