// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const dataStoresInterface = require('../../interfaces/MongoDB_Interface_DataStores');

/**
 * Creates the list data stores tool
 * @returns {Object} Configured tool for listing data stores
 */
function createListDataStoresTool() {
    return tool(
        async ({ project_name, project_version }, config) => {
            try {
                // Use provided parameters or extract from config context
                const contextProjectName = config?.configurable?.project_name;
                const contextProjectVersion = config?.configurable?.project_version;
                
                const finalProjectName = project_name || contextProjectName;
                const finalProjectVersion = project_version || contextProjectVersion;
                
                if (!finalProjectName || !finalProjectVersion) {
                    return JSON.stringify({
                        error: 'Project context not set. Please select a project first or provide project_name and project_version.'
                    });
                }
                
                console.log(`\n[List Data Stores] Listing stores for project ${finalProjectName} v${finalProjectVersion}...`);
                
                // Get all stores where this project has access
                const stores = await dataStoresInterface.getAllDataStores(
                    finalProjectName,
                    finalProjectVersion
                );
                
                console.log(`[List Data Stores] Found ${stores.length} store(s)`);
                
                if (stores.length === 0) {
                    return JSON.stringify({
                        message: `No data stores found in project ${finalProjectName} v${finalProjectVersion}`,
                        stores: []
                    }, null, 2);
                }
                
                // Format stores for display
                const formattedStores = stores.map(store => ({
                    name: store.storeName,
                    description: store.description,
                    file_count: store.fileCount || 0,
                    created_at: store.createdAt,
                    created_by: store.createdBy,
                    authorized_projects_count: store.authorizedProjects?.length || 1
                }));
                
                return JSON.stringify({
                    project: `${finalProjectName} v${finalProjectVersion}`,
                    store_count: stores.length,
                    stores: formattedStores
                }, null, 2);
                
            } catch (error) {
                console.error('[List Data Stores] Error:', error);
                return JSON.stringify({
                    error: `Failed to list data stores: ${error.message}`
                });
            }
        },
        {
            name: 'list_data_stores',
            description: `List all data stores for the current project or a specified project.

                Data stores are vector database tables where files are stored with embeddings for semantic search.
                Multiple projects can have access to the same data store (shared authorization model).
                
                Each store contains:
                - Store name and description
                - Number of files stored
                - Creation timestamp
                - Number of authorized projects

                Use this tool when the user asks:
                - "What data stores exist in this project?"
                - "List all available stores"
                - "Show me the data stores"
                - "How many stores do I have?"
                - "Which stores can I access?"

                The tool returns only stores where the current project has been granted access.
                
                If no project context is available in the current session, you can optionally specify
                project_name and project_version to list stores for a specific project.`,
            schema: z.object({
                project_name: z.string().optional().describe('Optional project name. If not provided, uses current project context.'),
                project_version: z.string().optional().describe('Optional project version. Required if project_name is provided.')
            })
        }
    );
}

module.exports = { createListDataStoresTool };
