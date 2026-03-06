// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const { TavilySearch } = require('@langchain/tavily');

/**
 * Creates the search web tool using Tavily AI
 * @returns {Object} Configured tool for searching the web
 */
function createSearchWebTool() {
    return tool(
        async ({ query, maxResults = 5 }, config) => {
            try {
                // Check if Tavily API key is configured
                if (!process.env.TAVILY_API_KEY || process.env.TAVILY_API_KEY === '""' || process.env.TAVILY_API_KEY.trim() === '') {
                    return 'Web search is not available. The TAVILY_API_KEY environment variable is not configured. Please contact your administrator to enable this feature.';
                }

                console.log(`\n[Web Search] Starting Tavily search...`);
                console.log(`  Query: "${query}"`);
                console.log(`  Max Results: ${maxResults}`);

                // Temporarily disable SSL verification for testing
                // process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

                // Create Tavily search tool instance
                const tavilyTool = new TavilySearch({
                    maxResults: Math.min(Math.max(1, maxResults), 10), // Clamp between 1-10
                    apiKey: process.env.TAVILY_API_KEY,
                    includeAnswer: true,
                    includeImages: false,
                    searchDepth: 'basic'
                });

                // Execute the search - TavilySearch expects an object with query property
                const searchResults = await tavilyTool.invoke({ query });
                
                // Re-enable SSL verification after search
                // process.env.NODE_TLS_REJECT_UNAUTHORIZED = '1';
                
                console.log(`[Web Search] Search completed, processing results...`);

                // Parse the results (Tavily returns a JSON string)
                let results;
                try {
                    results = typeof searchResults === 'string' ? JSON.parse(searchResults) : searchResults;
                } catch (parseError) {
                    console.error('[Web Search] Error parsing results:', parseError);
                    return `Web search completed but results could not be parsed: ${searchResults}`;
                }

                // Handle empty results
                if (!results || (Array.isArray(results) && results.length === 0)) {
                    return `No web search results found for query: "${query}". Try rephrasing the search query or using different keywords.`;
                }

                // Format results for agent consumption
                const formattedResults = formatResults(results, query);
                console.log(`[Web Search] Returning ${Array.isArray(results) ? results.length : 1} result(s) to agent`);

                return formattedResults;

            } catch (error) {
                console.error('[Web Search] Error:', error);
                
                // Provide helpful error messages
                if (error.message && error.message.includes('API key')) {
                    return 'Web search failed: Invalid or missing Tavily API key. Please check the TAVILY_API_KEY configuration.';
                } else if (error.message && error.message.includes('rate limit')) {
                    return 'Web search failed: API rate limit exceeded. Please try again later.';
                } else {
                    return `Web search error: ${error.message}`;
                }
            }
        },
        {
            name: 'search_web',
            description: `Search the internet for current information, news, documentation, or facts using Tavily AI.

                Use this tool when the user asks about:
                - Current events, news, or recent developments
                - Information not available in the project knowledge base
                - External documentation or technical references
                - Real-time data or statistics
                - Public APIs, libraries, or tools
                - General factual information from the web

                The tool performs semantic search across the web and returns relevant, high-quality results with content snippets and URLs.
                
                Note: This tool searches the public internet, not internal project data. For project-specific information, use search_knowledge_base instead.`,
            schema: z.object({
                query: z.string().describe('Search query for finding information on the web. Use natural language and be specific.'),
                maxResults: z.number().optional().default(5).describe('Maximum number of search results to return (1-10, default: 5)')
            })
        }
    );
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Format search results for agent consumption
 * @param {Array|Object} results - Search results from Tavily
 * @param {string} query - Original search query
 * @returns {string} Formatted results string
 */
function formatResults(results, query) {
    let response = '';
    
    // Extract answer and results array from Tavily response structure
    // Tavily returns: { answer: "...", results: [...] }
    const answer = results.answer || null;
    const resultsList = results.results || (Array.isArray(results) ? results : [results]);

    // Show AI-generated answer first if available
    if (answer) {
        response += `AI Summary: ${answer}\n\n`;
    }
    
    response += `Found ${resultsList.length} web search result${resultsList.length === 1 ? '' : 's'} for "${query}":\n\n`;

    for (let i = 0; i < resultsList.length; i++) {
        const result = resultsList[i];
        
        response += `${i + 1}. ${result.title || 'Untitled'}\n`;
        
        if (result.url) {
            response += `   URL: ${result.url}\n`;
        }
        
        if (result.content) {
            const maxContentLength = 500;
            const content = result.content.length > maxContentLength 
                ? result.content.substring(0, maxContentLength) + '...'
                : result.content;
            response += `   Content: ${content}\n`;
        }
        
        if (result.score !== undefined) {
            response += `   Relevance Score: ${result.score}\n`;
        }
        
        response += '\n';
    }

    return response;
}

module.exports = { createSearchWebTool };
