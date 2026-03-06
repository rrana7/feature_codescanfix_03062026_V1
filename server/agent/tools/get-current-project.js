// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

/**
 * Create the get current project tool
 * Allows agent to access current project context if it's been set
 * @returns {Tool} LangChain tool for getting current project context
 */
function createGetCurrentProjectTool() {
    return tool(
        async (_, config) => {
            try {
                const projectName = config?.configurable?.project_name;
                const projectVersion = config?.configurable?.project_version;

                if (!projectName || !projectVersion) {
                    return 'No current project context is set. Ask the user which project they want to work with, or list all available projects.';
                }

                return `Current project context: ${projectName} (Version ${projectVersion})`;
                
            } catch (error) {
                console.error('Error in getCurrentProjectTool:', error);
                return 'Unable to retrieve current project context.';
            }
        },
        {
            name: 'get_current_project',
            description: 'Get the current project context that has been set for this conversation. Use this when the user asks "what project am I working with?" or "what is the current project?"',
            schema: z.object({})
        }
    );
}

module.exports = { createGetCurrentProjectTool };
