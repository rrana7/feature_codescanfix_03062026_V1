/**
 * Shared tool icon and display name mappings used by the ChatBot and Agent Node UI.
 * Centralizes the mapping so both the chatbot ThinkingSteps and the
 * execution-results Agent Thinking dialog stay in sync.
 */

/**
 * Maps tool function names to Material Design Icons.
 */
export const TOOL_ICONS = {
    'get_current_project': 'mdi-folder-open',
    'get_current_data_flow': 'mdi-sitemap',
    'list_data_flows': 'mdi-format-list-bulleted',
    'get_data_flow': 'mdi-download',
    'get_data_flow_description': 'mdi-file-document-outline',
    'search_data_flows': 'mdi-file-search',
    'search_knowledge_base': 'mdi-database-search',
    'search_app_qna': 'mdi-help-circle-outline',
    'get_execution_results': 'mdi-chart-line',
    'suggest_data_flow_changes': 'mdi-auto-fix',
    'list_data_stores': 'mdi-database',
    'search_data_store': 'mdi-database-search-outline',
    'search_qna_documents': 'mdi-file-search-outline',
    'answer_qna_question': 'mdi-comment-question-outline',
    'search_web': 'mdi-web',
    // Web Fetch MCP tool
    'fetch': 'mdi-web-refresh',
    // SEC EDGAR MCP tools
    'get_cik_by_ticker': 'mdi-identifier',
    'get_company_info': 'mdi-domain',
    'search_companies': 'mdi-magnify',
    'get_company_facts': 'mdi-database',
    'get_recent_filings': 'mdi-file-document-multiple',
    'get_filing_content': 'mdi-file-document',
    'analyze_8k': 'mdi-file-chart',
    'get_filing_sections': 'mdi-file-tree',
    'get_financials': 'mdi-chart-bar',
    'get_segment_data': 'mdi-chart-pie',
    'get_key_metrics': 'mdi-gauge',
    'compare_periods': 'mdi-compare',
    'discover_company_metrics': 'mdi-lightbulb-outline',
    'get_xbrl_concepts': 'mdi-xml',
    'discover_xbrl_concepts': 'mdi-xml',
    'get_insider_transactions': 'mdi-swap-horizontal',
    'get_insider_summary': 'mdi-account-details',
    'get_form4_details': 'mdi-file-account',
    'analyze_form4_transactions': 'mdi-chart-timeline',
    'analyze_insider_sentiment': 'mdi-emoticon-outline'
};

/**
 * Maps tool function names to user-friendly action labels.
 */
export const TOOL_LABELS = {
    'get_current_project': 'Checking current project',
    'get_current_data_flow': 'Checking current data flow',
    'list_data_flows': 'Listing data flows',
    'get_data_flow': 'Loading data flow',
    'get_data_flow_description': 'Reading data flow description',
    'search_data_flows': 'Searching data flows',
    'search_knowledge_base': 'Searching knowledge base',
    'search_app_qna': 'Searching app documentation',
    'get_execution_results': 'Analyzing execution results',
    'suggest_data_flow_changes': 'Generating change suggestions',
    'list_data_stores': 'Listing data stores',
    'search_data_store': 'Searching data store',
    'search_qna_documents': 'Searching documents',
    'answer_qna_question': 'Reviewing documents',
    'search_web': 'Searching the web',
    // Web Fetch MCP tool
    'fetch': 'Fetching URL content',
    // SEC EDGAR MCP tools
    'get_cik_by_ticker': 'Looking up company CIK',
    'get_company_info': 'Fetching company information',
    'search_companies': 'Searching SEC companies',
    'get_company_facts': 'Retrieving company financial facts',
    'get_recent_filings': 'Getting recent SEC filings',
    'get_filing_content': 'Reading SEC filing content',
    'analyze_8k': 'Analyzing 8-K filing',
    'get_filing_sections': 'Extracting filing sections',
    'get_financials': 'Retrieving financial statements',
    'get_segment_data': 'Getting segment revenue data',
    'get_key_metrics': 'Fetching key financial metrics',
    'compare_periods': 'Comparing financial periods',
    'discover_company_metrics': 'Discovering company metrics',
    'get_xbrl_concepts': 'Extracting XBRL concepts',
    'discover_xbrl_concepts': 'Discovering XBRL concepts',
    'get_insider_transactions': 'Getting insider transactions',
    'get_insider_summary': 'Summarizing insider trading',
    'get_form4_details': 'Reading Form 4 details',
    'analyze_form4_transactions': 'Analyzing Form 4 transactions',
    'analyze_insider_sentiment': 'Analyzing insider sentiment'
};

/**
 * Returns the icon for a given tool name, or a default cog icon.
 * @param {string} toolName
 * @returns {string}
 */
export function getToolIcon(toolName) {
    return TOOL_ICONS[toolName] || 'mdi-cog';
}

/**
 * Returns the user-friendly label for a given tool name.
 * @param {string} toolName
 * @returns {string}
 */
export function getToolLabel(toolName) {
    return TOOL_LABELS[toolName] || `Using ${toolName}`;
}
