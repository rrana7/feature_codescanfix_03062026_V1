// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const aiInterface = require('../../interfaces/AI_Interface');
const mongoDBInterface = require('../../interfaces/MongoDB_Interface_Projects');
const postgresInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');

/**
 * Create the search data flows tool
 * @param {Object} vectorDBClient - PostgreSQL client instance
 * @returns {Tool} LangChain tool for searching data flows
 */
function createSearchDataFlowsTool(vectorDBClient) {
    return tool(
        async ({ query, project_name, project_version, limit = 3 }) => {
            try {
                // Debug logging
                const isDebugMode = process.env.AI_RAG_SEARCH_DEBUG_TOOLS === 'yes';
                if (isDebugMode) {
                    console.log(`[RAG Debug] Search query: "${query}"`);
                }

                // Step 1: Create embedding for the query
                const embeddingsModel = aiInterface.createEmbeddingsModel();
                const queryEmbedding = await embeddingsModel.embedQuery(query);

                // Debug logging
                if (isDebugMode) {
                    console.log(`[RAG Debug] Query embedding created (dimension: ${queryEmbedding.length}, first 5 values: [${queryEmbedding.slice(0, 5).map(v => v.toFixed(4)).join(', ')}...])`);
                }

                // Step 2: Search vector DB for similar flows
                const threshold = parseFloat(process.env.AI_RAG_SEARCH_SIMILARITY_THRESHOLD);
                if (!threshold || isNaN(threshold)) {
                    throw new Error('AI_RAG_SEARCH_SIMILARITY_THRESHOLD must be configured in environment variables');
                }
                
                const similarFlows = await postgresInterface.searchSimilarDataFlows(
                    vectorDBClient,
                    queryEmbedding,
                    limit,
                    threshold,
                    project_name,
                    project_version
                );

                if (!similarFlows || similarFlows.length === 0) {
                    return 'No similar data flows found for your query. Try broadening your search terms or listing all flows in the project.';
                }

                // Step 3: Group, rank, and limit results
                const flowGroups = groupFlowsByName(similarFlows);
                const topFlows = rankAndLimitFlows(flowGroups, limit);

                // Step 4: Enrich with full flow data from MongoDB
                const enrichedResults = await enrichResultsWithFlowData(topFlows);

                // Step 5: Return formatted results
                return JSON.stringify(enrichedResults, null, 2);

            } catch (error) {
                console.error('Error in searchDataFlowsTool:', error);
                return `Error searching data flows: ${error.message}`;
            }
        },
        {
            name: 'search_data_flows',
            description: 'Search for similar data flows using semantic search within a specific project. Use this tool when the user asks about data flows, ETL processes, transformations, or needs information about specific data flows. Always provide the project name and version from the current context.',
            schema: z.object({
                query: z.string().describe('The search query describing what data flows to find'),
                project_name: z.string().describe('Project name to search within (required)'),
                project_version: z.string().describe('Project version to search within (required)'),
                limit: z.number().optional().describe('Maximum number of results to return (default: 3)')
            })
        }
    );
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Groups vector search results by data flow (multiple description types per flow)
 * @param {Array} similarFlows - Raw search results from vector DB
 * @returns {Object} Flows grouped by project/version/name with their matches
 */
function groupFlowsByName(similarFlows) {
    const flowGroups = {};
    
    for (const flow of similarFlows) {
        const key = `${flow.project_name}|${flow.project_version}|${flow.data_flow_name}`;
        
        if (!flowGroups[key]) {
            flowGroups[key] = {
                project_name: flow.project_name,
                project_version: flow.project_version,
                data_flow_name: flow.data_flow_name,
                matches: []
            };
        }
        
        flowGroups[key].matches.push({
            description_type: flow.description_type,
            similarity: flow.similarity
        });
    }
    
    return flowGroups;
}

/**
 * Converts grouped flows to ranked list with best match per flow
 * @param {Object} flowGroups - Flows grouped by name
 * @param {number} limit - Maximum number of flows to return
 * @returns {Array} Ranked list of unique flows with their best matches
 */
function rankAndLimitFlows(flowGroups, limit) {
    const uniqueFlows = Object.values(flowGroups).map(group => {
        // Sort matches by similarity descending to get best match
        group.matches.sort((a, b) => b.similarity - a.similarity);
        
        return {
            project_name: group.project_name,
            project_version: group.project_version,
            data_flow_name: group.data_flow_name,
            best_match_type: group.matches[0].description_type,
            best_similarity: group.matches[0].similarity,
            all_matches: group.matches
        };
    });
    
    // Sort by best similarity and limit results
    uniqueFlows.sort((a, b) => b.best_similarity - a.best_similarity);
    return uniqueFlows.slice(0, limit);
}

/**
 * Enriches search results with full data flow details from MongoDB
 * @param {Array} topFlows - Ranked list of flows to enrich
 * @returns {Promise<Array>} Enriched results with full flow data
 */
async function enrichResultsWithFlowData(topFlows) {
    const enrichedResults = [];
    
    for (const flow of topFlows) {
        try {
            const fullDataFlow = await mongoDBInterface.readDataFlow(
                flow.project_name,
                flow.project_version,
                flow.data_flow_name
            );

            // Parse flow data
            let flowData = null;
            if (fullDataFlow.data?.flow) {
                flowData = typeof fullDataFlow.data.flow === 'string' 
                    ? JSON.parse(fullDataFlow.data.flow)
                    : fullDataFlow.data.flow;
            }

            enrichedResults.push({
                name: fullDataFlow.name,
                description: fullDataFlow.description,
                project: flow.project_name,
                version: flow.project_version,
                best_match_type: flow.best_match_type,
                similarity: flow.best_similarity,
                all_match_types: flow.all_matches
                    .map(m => `${m.description_type} (${m.similarity.toFixed(3)})`)
                    .join(', '),
                flowData: flowData
            });

        } catch (error) {
            console.error(
                `MongoDB retrieval error in searchDataFlowsTool - ` +
                `project: ${flow.project_name} v${flow.project_version}, ` +
                `flow: ${flow.data_flow_name}:`, 
                error.message
            );
        }
    }
    
    return enrichedResults;
}

module.exports = { createSearchDataFlowsTool };
