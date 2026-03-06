// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const fs = require('fs');
const path = require('path');

const aiInterface = require('../../interfaces/AI_Interface');
const postgresInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');
const AI_FAQ_EMBED_TABLE = process.env.AI_FAQ_EMBED_TABLE || 'faq_embeddings';

/**
 * Creates the search app QnA tool that can dynamically create tables and populate from JSON files
 * @param {Object} vectorDBClient - PostgreSQL vector DB client
 * @returns {Object} Configured tool for searching app-specific QnA content
 */
function createSearchAppQnATool(vectorDBClient) {
    return tool(
        async ({ query, table_name = null, limit = 5 }, config) => {
            try {
                console.log(`\n[App QnA Search] Starting search...`);
                console.log(`  Query: "${query}"`);
                console.log(`  Limit: ${limit}`);

                // Use provided table name or default
                const targetTable = table_name || AI_FAQ_EMBED_TABLE;
                console.log(`  Table: "${targetTable}"`);

                // Check if table exists
                const tableExists = await checkTableExists(vectorDBClient, targetTable);
                if (!tableExists) {
                    return `Table "${targetTable}" does not exist. Please use the manage-app-qna utility to create and populate it first.`;
                }

                // Get similarity threshold from environment
                const threshold = parseFloat(process.env.AI_RAG_SEARCH_SIMILARITY_THRESHOLD || '0.35');

                // Create embeddings model
                const embeddingsModel = aiInterface.createEmbeddingsModel();

                // Generate query embedding
                console.log(`[App QnA] Creating query embedding...`);
                const queryEmbedding = await embeddingsModel.embedQuery(query);
                console.log(`[App QnA] Query embedding created (dimension: ${queryEmbedding.length})`);

                // Search app QnA content
                console.log(`[App QnA] Searching vector database (threshold: ${threshold})...`);
                const results = await searchAppQnAContent(
                    vectorDBClient,
                    queryEmbedding,
                    targetTable,
                    limit,
                    threshold
                );

                console.log(`[App QnA] Found ${results.length} result(s)`);

                if (results.length === 0) {
                    return `No app QnA entries found matching the query "${query}".`;
                }

                // Format results
                const formattedResults = formatAppQnAResults(results);

                // Build response
                let response = `Found ${formattedResults.length} app QnA entr${formattedResults.length === 1 ? 'y' : 'ies'} matching "${query}":\n\n`;

                for (let i = 0; i < formattedResults.length; i++) {
                    const result = formattedResults[i];
                    response += `${i + 1}. **Content from page ${result.page || 'unknown'}**\n`;
                    response += `   Content: ${result.content}\n`;
                    response += `   Similarity: ${result.similarity}\n`;
                    response += '\n';
                }

                console.log(`[App QnA] Returning ${formattedResults.length} result(s) to agent`);
                return response;

            } catch (error) {
                console.error('[App QnA] Error:', error);
                return `Error searching app QnA content: ${error.message}`;
            }
        },
        {
            name: 'search_app_qna',
            description: `Search app-specific QnA content using semantic similarity.

                Use this tool when users have general questions about the app, features, how-to guides, or troubleshooting.

                Note: The QnA content must be loaded into the database first using the manage-app-qna utility.
                
                The tool performs semantic search on embedded content and returns relevant QnA entries with context.`,
            schema: z.object({
                query: z.string().describe('Search query for app-related questions. Use natural language - the tool performs semantic search.'),
                table_name: z.string().optional().describe('Optional custom table name to search. If not provided, uses default "faq_embeddings".'),
                limit: z.number().optional().default(5).describe('Maximum number of results to return (default: 5)')
            })
        }
    );
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Check if a table exists in the database
 * @param {Object} client - PostgreSQL client
 * @param {string} tableName - Table name to check
 * @returns {Promise<boolean>} True if table exists
 */
async function checkTableExists(client, tableName) {
    try {
        const result = await client.query(
            `SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = $1
            )`,
            [tableName]
        );
        return result.rows[0].exists;
    } catch (error) {
        console.error(`[App QnA] Error checking table existence:`, error);
        return false;
    }
}

/**
 * Search app QnA content using vector similarity
 * @param {Object} client - PostgreSQL client
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {string} tableName - Table name to search
 * @param {string} category - Optional category filter
 * @param {number} limit - Maximum results
 * @param {number} threshold - Similarity threshold
 * @returns {Promise<Array>} Search results
 */
async function searchAppQnAContent(client, queryEmbedding, tableName, limit = 5, threshold = 0.35) {
    try {
        let query = `
            SELECT 
                content,
                metadata,
                1 - (embedding <=> $1::vector) as similarity
            FROM ${tableName}
        `;

        const params = [JSON.stringify(queryEmbedding)];
        const whereConditions = [`1 - (embedding <=> $1::vector) >= $${params.length + 1}`];
        params.push(threshold);

        query += ` WHERE ${whereConditions.join(' AND ')}`;
        query += ` ORDER BY embedding <=> $1::vector ASC LIMIT $${params.length + 1}`;
        params.push(limit);

        const result = await client.query(query, params);
        return result.rows;

    } catch (error) {
        console.error(`[App QnA] Search error in table "${tableName}":`, error);
        throw error;
    }
}

/**
 * Format search results for agent consumption
 * @param {Array} results - Raw search results
 * @returns {Array} Formatted results
 */
function formatAppQnAResults(results) {
    return results.map(r => ({
        content: r.content.length > 300 ? r.content.substring(0, 300) + '...' : r.content,
        page: r.metadata?.page || null,
        similarity: parseFloat(r.similarity.toFixed(4))
    }));
}

module.exports = { createSearchAppQnATool };