// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const aiInterface = require('../../interfaces/AI_Interface');
const postgresInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');

/**
 * Creates the search knowledge base tool
 * @param {Object} vectorDBClient - PostgreSQL vector DB client
 * @returns {Object} Configured tool for searching knowledge base
 */
function createSearchKnowledgeBaseTool(vectorDBClient) {
    return tool(
        async ({ query, data_flow_name, project_name, project_version, limit = 5 }, config) => {
            try {
                console.log(`\n[Knowledge Base Search] Starting search...`);
                console.log(`  Query: "${query}"`);
                if (data_flow_name !== undefined) console.log(`  Data Flow Filter: ${data_flow_name || 'project-level'}`);
                if (project_name) console.log(`  Project Filter: ${project_name} v${project_version}`);
                console.log(`  Limit: ${limit}`);

                // Get similarity threshold from environment
                const threshold = parseFloat(process.env.AI_RAG_SEARCH_SIMILARITY_THRESHOLD || '0.35');

                // Create embeddings model
                const embeddingsModel = aiInterface.createEmbeddingsModel();

                // Generate query embedding
                console.log(`[KB Search] Creating query embedding...`);
                const queryEmbedding = await embeddingsModel.embedQuery(query);
                console.log(`[KB Search] Query embedding created (dimension: ${queryEmbedding.length})`);

                // Search knowledge base
                console.log(`[KB Search] Searching vector database (threshold: ${threshold})...`);
                const results = await postgresInterface.searchKnowledgeBase(
                    vectorDBClient,
                    queryEmbedding,
                    data_flow_name,
                    limit,
                    threshold,
                    project_name,
                    project_version
                );

                console.log(`[KB Search] Found ${results.length} result(s)`);

                if (results.length === 0) {
                    return `No knowledge base entries found matching the query "${query}"${data_flow_name !== undefined ? ` in data flow "${data_flow_name || 'project-level'}"` : ''}.`;
                }

                // Format results
                const formattedResults = formatResults(results);

                // Build response
                let response = `Found ${formattedResults.length} knowledge base entr${formattedResults.length === 1 ? 'y' : 'ies'} matching "${query}":\n\n`;

                for (let i = 0; i < formattedResults.length; i++) {
                    const result = formattedResults[i];
                    response += `${i + 1}. [${result.entity_type.toUpperCase()}] ${result.entity_name}\n`;
                    response += `   Project: ${result.project}\n`;
                    if (result.flow) response += `   Data Flow: ${result.flow}\n`;
                    if (result.feature) response += `   Feature: ${result.feature}\n`;
                    response += `   Entity ID: ${result.entity_id}\n`;
                    response += '\n';
                }

                console.log(`[KB Search] Returning ${formattedResults.length} result(s) to agent`);
                return response;

            } catch (error) {
                console.error('[KB Search] Error:', error);
                return `Error searching knowledge base: ${error.message}`;
            }
        },
        {
            name: 'search_knowledge_base',
            description: `Search across all project knowledge base content including project overviews, node documentation, features, and user stories using semantic similarity.

                Use this tool when the user asks questions like:
                - "What does this project do?" (searches project overviews)
                - "Which nodes filter data?" (searches node documentation)
                - "What features handle validation?" (searches feature descriptions)
                - "Find stories about API integration" (searches user stories)
                - "Show me compliance-related capabilities" (searches across all types)

                The tool returns the most relevant knowledge base entries with similarity scores and metadata.`,
            schema: z.object({
                query: z.string().describe('Search query describing what to find. Use natural language - the tool performs semantic search, not keyword matching.'),
                data_flow_name: z.string().optional().describe('Optional data flow name to limit search scope. Leave empty to search all flows. Use null (as string "null") to search only project-level content.'),
                project_name: z.string().optional().describe('Optional project name to limit search scope. If provided, project_version is also required.'),
                project_version: z.string().optional().describe('Optional project version to limit search scope. Required if project_name is provided.'),
                limit: z.number().optional().default(5).describe('Maximum number of results to return (default: 5)')
            })
        }
    );
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Parse description_type field to extract entity information.
 * Formats: 'project', 'node;nodeId;nodeName', 'feature;featureName', 'story;storyId;featureName'
 * @param {string} descriptionType - Description type string
 * @param {string} dataFlowName - Data flow name (null for project-level)
 * @returns {Object} Parsed entity information
 */
function parseDescriptionType(descriptionType, dataFlowName) {
    const parts = descriptionType.split(';');
    const entityType = parts[0];
    
    switch (entityType) {
        case 'project':
            return {
                entity_type: 'project',
                entity_name: 'Project Overview',
                entity_id: 'project'
            };
        
        case 'node':
            return {
                entity_type: 'node',
                entity_name: parts[2] || parts[1], // nodeName or nodeId
                entity_id: parts[1], // nodeId
                flow: dataFlowName
            };
        
        case 'feature':
            return {
                entity_type: 'feature',
                entity_name: parts[1], // featureName
                entity_id: parts[1],
                flow: dataFlowName
            };
        
        case 'story':
            return {
                entity_type: 'user_story',
                entity_name: parts[1], // storyId
                entity_id: parts[1],
                feature: parts[2], // featureName
                flow: dataFlowName
            };
        
        default:
            return {
                entity_type: entityType,
                entity_name: descriptionType,
                entity_id: descriptionType
            };
    }
}

/**
 * Format search results for agent consumption
 * @param {Array} results - Raw search results from vector DB
 * @returns {Array} Formatted results with relevant metadata
 */
function formatResults(results) {
    return results.map(r => {
        const parsed = parseDescriptionType(r.description_type, r.data_flow_name);
        return {
            entity_type: parsed.entity_type,
            entity_name: parsed.entity_name,
            entity_id: parsed.entity_id,
            similarity: parseFloat(r.similarity.toFixed(4)),
            project: `${r.project_name} v${r.project_version}`,
            flow: parsed.flow || null,
            feature: parsed.feature || null
        };
    });
}

module.exports = { createSearchKnowledgeBaseTool };