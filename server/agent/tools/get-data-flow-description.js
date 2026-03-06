// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

const postgresInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');

/**
 * Create the get data flow description tool
 * @param {Client} vectorDBClient - PostgreSQL vector database client instance
 * @returns {Tool} LangChain tool for getting data flow descriptions
 */
function createGetDataFlowDescriptionTool(vectorDBClient) {
    return tool(
        async ({ projectName, projectVersion, dataFlowName }) => {
            try {
                // Get business description from Vector DB
                const description = await postgresInterface.getDataFlowDescription(
                    vectorDBClient,
                    projectName,
                    projectVersion,
                    dataFlowName,
                    'Business'
                );
                
                if (description) {
                    return JSON.stringify({
                        projectName,
                        projectVersion,
                        dataFlowName,
                        description
                    }, null, 2);
                } else {
                    return `No description found for data flow "${dataFlowName}" in project "${projectName}" v${projectVersion}. The description may not have been generated yet.`;
                }
                
            } catch (error) {
                console.error('Error in getDataFlowDescriptionTool:', error);
                return `Error retrieving description: ${error.message}`;
            }
        },
        {
            name: 'get_data_flow_description',
            description: 'Get the business description for a specific data flow from the Vector database. Use this when the user asks what a specific flow does, or when explaining what flows in a project do. The description provides a business-friendly explanation of the data flow\'s purpose and functionality.',
            schema: z.object({
                projectName: z.string().describe('The name of the project'),
                projectVersion: z.string().describe('The version of the project'),
                dataFlowName: z.string().describe('The name of the data flow to get description for')
            })
        }
    );
}

module.exports = { createGetDataFlowDescriptionTool };
