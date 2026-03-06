// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const dataStoresInterface = require('../../interfaces/MongoDB_Interface_DataStores');
const postgresDataStoresInterface = require('../../interfaces/PostgreSQL_Interface_DataStores');
const aiInterface = require('../../interfaces/AI_Interface');

/**
 * Creates the search data store tool
 * @returns {Object} Configured tool for searching data stores
 */
function createSearchDataStoreTool() {
    return tool(
        async ({ query, store_name, search_all_stores, limit = 20, threshold }, config) => {
            try {
                // Extract project context
                const project_name = config?.configurable?.project_name;
                const project_version = config?.configurable?.project_version;
                
                if (!project_name || !project_version) {
                    return JSON.stringify({
                        error: 'Project context not set. Please select a project first.'
                    });
                }
                
                // Set default threshold from environment
                const searchThreshold = threshold !== undefined 
                    ? threshold 
                    : parseFloat(process.env.AI_RAG_SEARCH_SIMILARITY_THRESHOLD || '0.35');
                
                console.log(`\n[Search Data Store] Query: "${query}"`);
                console.log(`[Search Data Store] Project: ${project_name} v${project_version}`);
                console.log(`[Search Data Store] Store: ${search_all_stores ? 'ALL' : store_name || 'NONE SPECIFIED'}`);
                console.log(`[Search Data Store] Limit: ${limit}, Threshold: ${searchThreshold}`);
                
                // Generate query embedding
                console.log(`[Search Data Store] Creating query embedding...`);
                const embeddingsModel = aiInterface.createEmbeddingsModel();
                const queryEmbedding = await embeddingsModel.embedQuery(query);
                console.log(`[Search Data Store] Query embedding created (dimension: ${queryEmbedding.length})`);
                
                let results = [];
                
                if (search_all_stores) {
                    // Search across all stores in project
                    console.log(`[Search Data Store] Searching across all stores...`);
                    
                    const stores = await dataStoresInterface.getAllDataStores(project_name, project_version);
                    
                    if (stores.length === 0) {
                        return JSON.stringify({
                            message: 'No data stores found in this project',
                            results: []
                        }, null, 2);
                    }
                    
                    const storeNames = stores.map(s => s.storeName);
                    console.log(`[Search Data Store] Searching ${storeNames.length} store(s)...`);
                    
                    results = await postgresDataStoresInterface.searchAcrossDataStores(
                        storeNames,
                        queryEmbedding,
                        limit,
                        searchThreshold
                    );
                    
                    // Results already include store_name from query
                    
                } else if (store_name) {
                    // Search specific store
                    console.log(`[Search Data Store] Searching store: ${store_name}...`);
                    
                    // Check if project has access to this store
                    const hasAccess = await dataStoresInterface.hasProjectAccess(store_name, project_name, project_version);
                    
                    if (!hasAccess) {
                        return JSON.stringify({
                            error: `Access denied: Project ${project_name} v${project_version} does not have access to store ${store_name}`
                        });
                    }
                    
                    const store = await dataStoresInterface.getDataStore(store_name);
                    
                    if (!store) {
                        return JSON.stringify({
                            error: `Data store not found: ${store_name}`
                        });
                    }
                    
                    results = await postgresDataStoresInterface.searchDataStoreFiles(
                        store_name,
                        queryEmbedding,
                        limit,
                        searchThreshold
                    );
                    
                    // Results already include store_name from query
                    
                } else {
                    return JSON.stringify({
                        error: 'Must specify either store_name or set search_all_stores to true'
                    });
                }
                
                console.log(`[Search Data Store] Found ${results.length} result(s)`);
                
                if (results.length === 0) {
                    return JSON.stringify({
                        message: `No files found matching query "${query}" (threshold: ${searchThreshold})`,
                        results: []
                    }, null, 2);
                }
                
                // Format results
                const formattedResults = results.map(result => ({
                    file_name: result.file_name,
                    file_type: result.file_type,
                    store_name: result.store_name,
                    similarity: parseFloat(result.similarity.toFixed(4)),
                    description: result.description_text || 'No description',
                    custom_attributes: result.custom_attributes || {},
                    file_path: result.file_path,
                    file_metadata: result.file_metadata || null
                }));
                
                return JSON.stringify({
                    query,
                    project: `${project_name} v${project_version}`,
                    scope: search_all_stores ? 'all stores' : store_name,
                    result_count: results.length,
                    threshold: searchThreshold,
                    results: formattedResults
                }, null, 2);
                
            } catch (error) {
                console.error('[Search Data Store] Error:', error);
                return JSON.stringify({
                    error: `Failed to search data store: ${error.message}`
                });
            }
        },
        {
            name: 'search_data_store',
            description: `Search for files in data stores using semantic similarity search.

                This tool performs AI-powered semantic search across files stored in data stores.
                Files are matched based on the similarity between the query and their:
                - AI-generated descriptions
                - Custom attributes (metadata)

                Use this tool when the user asks:
                - "Find files about customer complaints" (searches descriptions and metadata)
                - "Search for product documentation" (semantic search across stores)
                - "What files contain information about pricing?" (similarity-based retrieval)
                - "Show me files related to API integration" (vector search)

                Search Options:
                1. Single Store: Specify store_name to search one store
                2. All Stores: Set search_all_stores=true to search across all project stores

                Returns:
                - File name, type, and path
                - Store name where file is located
                - Similarity score (0-1, higher is better match)
                - AI-generated description
                - Custom attributes (metadata)
                - file_metadata (for Word/PDF files only): AI-analyzed document structure with:
                  * recommendedTableIndex: Which table to extract from multi-table documents
                  * hasHeaders: Whether the table has headers
                  * hasFooterRows: Whether the table has footer/total rows
                  * recommendedFileRowLimit: Row limit to exclude footer rows
                  * reasoning: Explanation of the recommendations

                The similarity threshold defaults to 0.35 but can be adjusted (0-1 scale).
                Higher threshold = stricter matching, lower = more results.`,
            schema: z.object({
                query: z.string().describe('Search query in natural language. Use descriptive text to find semantically similar files.'),
                store_name: z.string().optional().describe('Name of the specific data store to search. Leave empty if search_all_stores is true.'),
                search_all_stores: z.boolean().optional().default(false).describe('Set to true to search across all data stores in the project. If true, store_name is ignored.'),
                limit: z.number().optional().default(5).describe('Maximum number of results to return (default: 20)'),
                threshold: z.number().optional().describe('Minimum similarity threshold 0-1 (default: 0.35). Higher = stricter matching.')
            })
        }
    );
}

module.exports = { createSearchDataStoreTool };
