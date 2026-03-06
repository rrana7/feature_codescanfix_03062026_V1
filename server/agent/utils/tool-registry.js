// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Import all tool factory functions
const { createGetCurrentProjectTool } = require('../tools/get-current-project');
const { createGetCurrentDataFlowTool } = require('../tools/get-current-data-flow');
const { createListDataFlowsTool } = require('../tools/list-data-flows');
const { createGetDataFlowTool } = require('../tools/get-data-flow');
const { createGetDataFlowDescriptionTool } = require('../tools/get-data-flow-description');
const { createSearchDataFlowsTool } = require('../tools/search-data-flows');
const { createSearchKnowledgeBaseTool } = require('../tools/search-knowledge-base');
const { createSearchAppQnATool } = require('../tools/search-app-qna');
const { createGetExecutionResultsTool } = require('../tools/get-execution-results');
const { createListDataStoresTool } = require('../tools/list-data-stores');
const { createSearchDataStoreTool } = require('../tools/search-data-store');
const { createSearchQnADocumentsTool } = require('../tools/search-qna-documents');
const { createAnswerQnAQuestionTool } = require('../tools/answer-qna-question');
const { createSearchWebTool } = require('../tools/search-web');

/**
 * Core tools that are pre-selected for every new persona.
 * These provide essential project and data flow context to the agent.
 */
const DEFAULT_TOOLS = [
    'get_current_project',
    'get_current_data_flow',
    'list_data_flows',
    'get_data_flow',
    'get_data_flow_description',
    'search_data_flows'
];

/**
 * Tool groups that organize individual tools into logical categories for the Persona UI.
 * Each group appears as a single selectable item. When selected, all tools in the group
 * are attached to the persona.
 */
const TOOL_GROUPS = [
    {
        id: 'default_tools',
        name: 'Default Tool',
        description: 'Core project and data flow context tools (always available at runtime)',
        icon: 'mdi-cog-outline',
        tools: DEFAULT_TOOLS,
        isDefault: true
    },
    {
        id: 'execution_results',
        name: 'Get Execution Results',
        description: 'Retrieve the most recent data flow execution results',
        icon: 'mdi-play-circle-outline',
        tools: ['get_execution_results']
    },
    {
        id: 'search_knowledge_base',
        name: 'Search Knowledge Base',
        description: 'Search project documentation, nodes, features, and user stories',
        icon: 'mdi-book-search-outline',
        tools: ['search_knowledge_base']
    },
    {
        id: 'documents',
        name: 'Documents',
        description: 'Search, browse, and interact with data store documents using semantic search and Q&A',
        icon: 'mdi-file-search-outline',
        tools: ['list_data_stores', 'search_data_store', 'search_qna_documents', 'answer_qna_question']
    },
    {
        id: 'search_app_qna',
        name: 'Search App Q&A',
        description: 'Search application help and how-to content',
        icon: 'mdi-help-circle-outline',
        tools: ['search_app_qna']
    },
    {
        id: 'search_web',
        name: 'Web Search',
        description: 'Search the internet for current information, news, and documentation',
        icon: 'mdi-web',
        tools: ['search_web']
    },
    {
        id: 'fetch',
        name: 'Web Fetch',
        description: 'Fetch and read any URL from the internet, returning content as markdown',
        icon: 'mdi-web',
        tools: ['fetch'],
        isMcp: true
    },
    {
        id: 'sec_edgar',
        name: 'SEC EDGAR',
        description: 'Access SEC EDGAR data: company info, filings (10-K, 10-Q, 8-K), financial statements, and insider trading via MCP',
        icon: 'mdi-bank',
        tools: [
            'get_cik_by_ticker', 'get_company_info', 'search_companies', 'get_company_facts',
            'get_recent_filings', 'get_filing_content', 'analyze_8k', 'get_filing_sections',
            'get_financials', 'get_segment_data', 'get_key_metrics', 'compare_periods',
            'discover_company_metrics', 'get_xbrl_concepts', 'discover_xbrl_concepts',
            'get_insider_transactions', 'get_insider_summary', 'get_form4_details',
            'analyze_form4_transactions', 'analyze_insider_sentiment'
        ],
        isMcp: true
    }
];

/**
 * Registry mapping tool names to their factory functions and metadata.
 * Each entry contains:
 *   - factory: the createXxxTool function
 *   - needsVectorDB: whether the factory requires a vectorDBClient argument
 *   - description: human-readable description for the Persona UI
 *   - configSchema: optional config parameters the tool accepts (for per-tool overrides)
 */
const TOOL_REGISTRY = {
    get_current_project: {
        factory: createGetCurrentProjectTool,
        needsVectorDB: false,
        description: 'Get current project context (name, version, type)',
        configSchema: {}
    },
    get_current_data_flow: {
        factory: createGetCurrentDataFlowTool,
        needsVectorDB: false,
        description: 'Get current data flow name',
        configSchema: {}
    },
    list_data_flows: {
        factory: createListDataFlowsTool,
        needsVectorDB: false,
        description: 'List all data flows in the project',
        configSchema: {}
    },
    get_data_flow: {
        factory: createGetDataFlowTool,
        needsVectorDB: false,
        description: 'Get detailed information about a specific data flow',
        configSchema: {}
    },
    get_data_flow_description: {
        factory: createGetDataFlowDescriptionTool,
        needsVectorDB: true,
        description: 'Get AI-generated descriptions of data flows using vector DB',
        configSchema: {}
    },
    search_data_flows: {
        factory: createSearchDataFlowsTool,
        needsVectorDB: true,
        description: 'Semantic search for data flows by functionality',
        configSchema: {}
    },
    search_knowledge_base: {
        factory: createSearchKnowledgeBaseTool,
        needsVectorDB: true,
        description: 'Search project documentation, nodes, features, and user stories',
        configSchema: {}
    },
    search_app_qna: {
        factory: createSearchAppQnATool,
        needsVectorDB: true,
        description: 'Search application help and how-to content',
        configSchema: {}
    },
    get_execution_results: {
        factory: createGetExecutionResultsTool,
        needsVectorDB: false,
        description: 'Get most recent flow execution results',
        configSchema: {}
    },
    list_data_stores: {
        factory: createListDataStoresTool,
        needsVectorDB: false,
        description: 'List all data stores in the project',
        configSchema: {}
    },
    search_data_store: {
        factory: createSearchDataStoreTool,
        needsVectorDB: false,
        description: 'Find documents in data stores using semantic similarity search',
        configSchema: {}
    },
    search_qna_documents: {
        factory: createSearchQnADocumentsTool,
        needsVectorDB: false,
        description: 'Find relevant document chunks using semantic search',
        configSchema: {}
    },
    answer_qna_question: {
        factory: createAnswerQnAQuestionTool,
        needsVectorDB: false,
        description: 'Get AI-powered answers from document content (RAG)',
        configSchema: {}
    },
    search_web: {
        factory: createSearchWebTool,
        needsVectorDB: false,
        description: 'Search the web for current information using Tavily AI',
        configSchema: {}
    }
};

/**
 * Returns the list of available tools with their metadata for the Persona UI.
 * 
 * @returns {Array<Object>} Array of { name, description, configSchema }
 */
function getAvailableTools() {
    return Object.entries(TOOL_REGISTRY).map(([name, entry]) => ({
        name,
        description: entry.description,
        configSchema: entry.configSchema
    }));
}

/**
 * Returns the tool groups for the Persona UI.
 * Each group contains an ID, name, description, icon, and the list of tool names.
 *
 * @returns {Array<Object>} Array of tool group definitions
 */
function getToolGroups() {
    return TOOL_GROUPS.map(group => ({
        id: group.id,
        name: group.name,
        description: group.description,
        icon: group.icon,
        tools: group.tools,
        isDefault: group.isDefault || false
    }));
}

// Set of all tool names provided by MCP servers (not in TOOL_REGISTRY — loaded dynamically at runtime).
// Used to silently skip them in createScopedToolSet rather than logging spurious warnings.
const MCP_TOOL_NAMES = new Set(
    TOOL_GROUPS.filter(g => g.isMcp).flatMap(g => g.tools)
);

/**
 * Creates a scoped set of LangChain tool instances based on the selected tool names.
 * Only the tools referenced in `selectedTools` are instantiated.
 * MCP tools (isMcp groups) are always appended at runtime and are silently skipped here.
 *
 * @param {Array<Object>} selectedTools - Array of { toolName: string, config: object }
 * @param {Object|null} vectorDBClient - PostgreSQL vector DB client (required for some tools)
 * @returns {Array} Array of instantiated LangChain tool objects
 */
function createScopedToolSet(selectedTools, vectorDBClient = null) {
    const tools = [];

    for (const { toolName } of selectedTools) {
        if (MCP_TOOL_NAMES.has(toolName)) continue; // provided by MCP server at runtime
        const entry = TOOL_REGISTRY[toolName];
        if (!entry) {
            console.warn(`[Tool Registry] Unknown tool: ${toolName}, skipping`);
            continue;
        }

        try {
            const toolInstance = entry.needsVectorDB
                ? entry.factory(vectorDBClient)
                : entry.factory();
            tools.push(toolInstance);
        } catch (err) {
            console.error(`[Tool Registry] Error creating tool ${toolName}:`, err);
        }
    }

    return tools;
}

/**
 * Generates a filtered tool listing string for use in the agent system prompt.
 * Only lists the tools that were selected for the persona.
 *
 * @param {Array<Object>} selectedTools - Array of { toolName: string, config: object }
 * @returns {string} Formatted tool listing for the system prompt
 */
function getToolListingForPrompt(selectedTools) {
    const lines = selectedTools.map(({ toolName }) => {
        if (TOOL_REGISTRY[toolName]) {
            return `- ${toolName}: ${TOOL_REGISTRY[toolName].description}`;
        }
        if (MCP_TOOL_NAMES.has(toolName)) {
            const group = TOOL_GROUPS.find(g => g.isMcp && g.tools.includes(toolName));
            return `- ${toolName}: ${group ? group.name + ' MCP tool' : 'MCP tool'}`;
        }
        return null;
    }).filter(Boolean);

    return lines.join('\n');
}

module.exports = {
    getAvailableTools,
    getToolGroups,
    createScopedToolSet,
    getToolListingForPrompt,
    TOOL_REGISTRY,
    TOOL_GROUPS,
    DEFAULT_TOOLS,
    MCP_TOOL_NAMES
};
