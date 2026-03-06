// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { createReactAgent } = require('@langchain/langgraph/prebuilt');
const { MemorySaver } = require('@langchain/langgraph');

// Load environment variables
require('dotenv').config();

// Import interfaces
const aiInterface = require('../interfaces/AI_Interface');
const postgresInterface = require('../interfaces/PostgreSQL_Interface_VectorDB');

// Import utilities
const { processAgentResponse } = require('./utils/process-agent-response');
const { contentToString } = require('./utils/content-helpers');

// Import tools
const { createGetCurrentProjectTool } = require('./tools/get-current-project');
const { createGetCurrentDataFlowTool } = require('./tools/get-current-data-flow');
const { createListDataFlowsTool } = require('./tools/list-data-flows');
const { createGetDataFlowTool } = require('./tools/get-data-flow');
const { createGetDataFlowDescriptionTool } = require('./tools/get-data-flow-description');
const { createSearchDataFlowsTool } = require('./tools/search-data-flows');
const { createSearchKnowledgeBaseTool } = require('./tools/search-knowledge-base');
const { createSearchAppQnATool } = require('./tools/search-app-qna');
const { createGetExecutionResultsTool } = require('./tools/get-execution-results');
const { createSuggestDataFlowChangesTool } = require('./tools/suggest-data-flow-changes');
const { createListDataStoresTool } = require('./tools/list-data-stores');
const { createSearchDataStoreTool } = require('./tools/search-data-store');
const { createSearchQnADocumentsTool } = require('./tools/search-qna-documents');
const { createAnswerQnAQuestionTool } = require('./tools/answer-qna-question');
const { createSearchWebTool } = require('./tools/search-web');

// Import prompts
const { SYSTEM_PROMPT } = require('./prompts/system-prompt');

const path = require('path');
const fs = require('fs');

// PostgreSQL client instance (shared across the agent)
let vectorDBClient = null;

// MCP client and tools (loaded from mcp-servers.json at startup)
let mcpClient = null;
let mcpTools = [];

// LLM temperature and max tokens
const temperature = Number(process.env.AI_AGENT_TEMPERATURE || 0.0);
const maxTokens = Number(process.env.AI_AGENT_MAX_TOKENS || 10000);

/**
 * Initialize vector database connection
 * @returns {Promise<void>}
 */
async function initializeVectorDB() {
    if (!vectorDBClient) {
        vectorDBClient = await postgresInterface.initializeVectorDB();
    }
}

/**
 * Initialize MCP client and load tools from configured MCP servers.
 * Reads server config from server/agent/mcp-servers.json.
 * Fails gracefully — if any server fails, the agent starts with built-in tools only.
 * @returns {Promise<void>}
 */
async function initializeMcpServers() {
    const configPath = path.join(__dirname, 'mcp-servers.json');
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
        console.log(`Loaded ${mcpTools.length} tool(s) from MCP servers`);
    } catch (err) {
        console.warn('Warning: MCP server initialization failed:', err.message);
        mcpTools = [];
    }
}

// Create the LLM model
const model = aiInterface.createLLMModel(temperature, maxTokens);

// Initialize memory to persist state between graph runs
const checkpointSaver = new MemorySaver();

// Initialize tools (will be created after vector DB is initialized)
let agent = null;

// Ensure agent is initialized
initializeAgent();

/**
 * Initialize the agent with tools
 * @returns {Promise<void>}
 */
async function initializeAgent() {
    if (!agent) {
        // Ensure vector DB and MCP servers are initialized first
        await initializeVectorDB();
        await initializeMcpServers();

        // Create tools
        const tools = [
            createGetCurrentProjectTool(),
            createGetCurrentDataFlowTool(),
            createListDataFlowsTool(),
            createGetDataFlowTool(),
            createGetDataFlowDescriptionTool(vectorDBClient),
            createSearchDataFlowsTool(vectorDBClient),
            createSearchKnowledgeBaseTool(vectorDBClient),
            createSearchAppQnATool(vectorDBClient),
            createGetExecutionResultsTool(),
            createSuggestDataFlowChangesTool(),
            createListDataStoresTool(),
            createSearchDataStoreTool(),
            createSearchQnADocumentsTool(),
            createAnswerQnAQuestionTool(),
            createSearchWebTool(),
            ...mcpTools,
        ];

        // Create the agent with tools
        agent = createReactAgent({
            llm: model,
            tools,
            checkpointSaver,
            // Use messageModifier as function to inject dynamic context without breaking cache
            messageModifier: (messages, config) => {
                // Build dynamic context from config (visible to agent)
                const contextParts = [];
                if (config?.configurable?.project_name && config?.configurable?.project_version) {
                    contextParts.push(`Project: ${config.configurable.project_name} (v${config.configurable.project_version})`);
                }
                if (config?.configurable?.data_flow_name) {
                    contextParts.push(`Data Flow: ${config.configurable.data_flow_name}`);
                }
                if (config?.configurable?.project_type) {
                    contextParts.push(`Type: ${config.configurable.project_type}`);
                }

                const systemMessages = [
                    {
                        type: "system",
                        content: SYSTEM_PROMPT,
                        cache_control: { type: "ephemeral" }  // Cached base prompt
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
    }
}

/**
 * Gets a response from the AI agent for a given message and thread with streaming support
 * 
 * The agent streams events in real-time:
 * - tool_start: When agent begins using a tool
 * - tool_end: When agent completes a tool call
 * - token: Individual text tokens as they're generated
 * - complete: Final structured response with all metadata
 * 
 * @param {string} threadId - The conversation thread ID
 * @param {string} message - The user's input message
 * @param {Object} context - Optional project context for session scoping
 * @param {string} context.project_name - Name of the current project
 * @param {string} context.project_version - Version of the current project
 * @param {string} context.data_flow_name - Name of the current data flow
 * @param {Object} context.draft_data_flow - Draft data flow with unsaved changes
 * @param {Object} context.execution_results - Results from flow execution
 * @param {string} fileContent - Optional file content to include in the message
 * @param {string} uploadedFileName - Optional file name
 * @param {Function} eventCallback - Callback function to handle streaming events
 * @returns {Promise<Object>} Final structured response after streaming completes
 * @throws {Error} If thread not found or agent fails to respond
 */
async function getChatResponse(threadId, message, context = {}, fileContent = null, uploadedFileName = null, eventCallback = null) {
    try {
        // Ensure agent is initialized
        await initializeAgent();

        const config = {
            configurable: {
                thread_id: threadId,
                ...(context.project_name && { project_name: context.project_name }),
                ...(context.project_version && { project_version: context.project_version }),
                ...(context.data_flow_name && { data_flow_name: context.data_flow_name }),
                ...(context.draft_data_flow && { draft_data_flow: context.draft_data_flow }),
                ...(context.execution_results && { execution_results: context.execution_results }),
                ...(context.project_type && { project_type: context.project_type })
            }
        };

        // Build the message content with optional file content
        // NOTE: Session context is now injected via messageModifier (not prepended to message)
        let messageContent = message;
        if (fileContent && uploadedFileName) {
            messageContent = `${message}\n\n--- File Content from "${uploadedFileName}" (provided below) ---\n${fileContent}\n--- End of file content ---`;
        } else if (fileContent) {
            messageContent = `${message}\n\n--- File Content (provided below) ---\n${fileContent}\n--- End of file content ---`;
        }

        const input = {
            messages: [
                {
                    role: 'user',
                    content: messageContent,
                },
            ],
        };

        let finalResult = null;
        let allMessages = [];
        let lastEmittedContent = '';

        // Stream the agent's response
        const stream = await agent.stream(input, config);

        for await (const chunk of stream) {
            // Handle different chunk types from LangGraph
            if (chunk.agent) {
                // Agent messages contain the LLM output
                const agentMessages = chunk.agent.messages;
                if (agentMessages && agentMessages.length > 0) {
                    for (const msg of agentMessages) {
                        allMessages.push(msg);

                        // Check for tool calls in AI messages (tool invocation started)
                        if (msg._getType() === 'ai' && msg.tool_calls && msg.tool_calls.length > 0) {
                            for (const toolCall of msg.tool_calls) {
                                if (eventCallback) {
                                    eventCallback({
                                        type: 'tool_start',
                                        tool: toolCall.name,
                                        args: toolCall.args
                                    });
                                }
                            }
                        }

                        // Stream tokens from AI messages (only if content is new/different)
                        if (msg._getType() === 'ai' && msg.content && msg.content !== lastEmittedContent) {
                            // Normalize content - handle both AWS Bedrock (string) and Azure AI Foundry (array) formats
                            const currentContent = contentToString(msg.content);
                            
                            if (currentContent !== lastEmittedContent) {
                                lastEmittedContent = currentContent;
                                
                                // Check if this is the final token based on response metadata
                                const isFinal = msg.response_metadata?.stopReason === 'end_turn';

                                if (eventCallback) {
                                    eventCallback({
                                        type: 'token',
                                        content: currentContent,
                                        isFinal: isFinal
                                    });
                                }
                            }
                        }
                    }
                }
            } else if (chunk.tools) {
                // Tool execution events
                const toolMessages = chunk.tools.messages;
                if (toolMessages && toolMessages.length > 0) {
                    for (const msg of toolMessages) {
                        allMessages.push(msg);

                        // Tool execution completed
                        if (msg._getType() === 'tool' && eventCallback) {
                            eventCallback({
                                type: 'tool_end',
                                tool: msg.name,
                                content: msg.content,
                                artifact: msg.artifact ?? null
                            });
                        }
                    }
                }
            }
        }
        
        // Reconstruct the final result
        finalResult = { messages: allMessages };

        // Process the agent's response and determine type
        const processedResponse = await processAgentResponse(finalResult);

        // Send complete event with final structured response
        if (eventCallback) {
            eventCallback({
                type: 'complete',
                data: processedResponse
            });
        }

        return processedResponse;

    } catch (error) {
        console.error('Error getting chat response:', error);

        // Send error event if callback exists
        if (eventCallback) {
            eventCallback({
                type: 'error',
                error: error.message
            });
        }

        throw error;
    }
}

/**
 * Cleanup function to close database connections
 * @returns {Promise<void>}
 */
async function cleanup() {
    if (mcpClient) {
        await mcpClient.close();
        mcpClient = null;
        mcpTools = [];
    }
    await postgresInterface.closeConnection(vectorDBClient);
    vectorDBClient = null;
    agent = null;
}

module.exports = {
    getChatResponse,
    cleanup
};
