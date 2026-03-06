// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

/**
 * Create the get current data flow tool
 * Allows agent to access current data flow context if it's been set
 * @returns {Tool} LangChain tool for getting current data flow name
 */
function createGetCurrentDataFlowTool() {
    return tool(
        async (_, config) => {
            try {
                const dataFlowName = config?.configurable?.data_flow_name;

                if (!dataFlowName) {
                    return 'No current data flow context is set. The user is not currently viewing or working with a specific data flow. Ask the user which data flow they want to work with, or use the search_data_flows or list_data_flows tools to help them find one.';
                }

                return `Current data flow context: "${dataFlowName}"`;
                
            } catch (error) {
                console.error('Error in getCurrentDataFlowTool:', error);
                return 'Unable to retrieve current data flow context.';
            }
        },
        {
            name: 'get_current_data_flow',
            description: 'Get the current data flow name that the user is viewing or working with in this conversation. Use this when the user asks "what data flow am I looking at?" or "what is the current flow?" or when they refer to "this flow" or "my flow" without specifying a name.',
            schema: z.object({})
        }
    );
}

module.exports = { createGetCurrentDataFlowTool };
