// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const mongoDBInterface = require('../../interfaces/MongoDB_Interface_Projects');

/**
 * Create the list data flows tool
 * @returns {Tool} LangChain tool for listing data flows in a project
 */
function createListDataFlowsTool() {
    return tool(
        async ({ projectName, projectVersion }, config) => {
            try {
                // Use provided params, or fall back to session context
                const projectName = projectName || config?.configurable?.project_name;
                const projectVersion = projectVersion || config?.configurable?.project_version;

                if (!projectName || !projectVersion) {
                    return 'No project context available. Cannot list data flows without a project name and version.';
                }

                const dataFlows = await mongoDBInterface.listDataFlows(projectName, projectVersion);
                return JSON.stringify(dataFlows, null, 2);

            } catch (error) {
                console.error('Error in listDataFlowsTool:', error);
                return `Error listing data flows: ${error.message}`;
            }
        },
        {
            name: 'list_data_flows',
            description: 'List all data flows in the current project (reads from session context automatically). Optionally specify projectName and projectVersion to list flows from a different project.',
            schema: z.object({
                projectName: z.string().optional().describe('Optional: The name of the project (defaults to current session project)'),
                projectVersion: z.string().optional().describe('Optional: The version of the project (defaults to current session version)')
            })
        }
    );
}

module.exports = { createListDataFlowsTool };
