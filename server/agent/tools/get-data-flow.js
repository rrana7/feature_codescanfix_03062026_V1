// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const mdbInterface = require('../../interfaces/MongoDB_Interface_Projects');

/**
 * Creates a tool for retrieving a specific data flow by name
 * @returns {import('@langchain/core/tools').Tool} LangChain tool
 */
function createGetDataFlowTool() {
    return tool(
        async ({ data_flow_name }, config) => {
            try {
                // Extract context from config
                const project_name = config?.configurable?.project_name;
                const project_version = config?.configurable?.project_version;
                
                // Validate context is available
                if (!project_name || !project_version) {
                    return JSON.stringify({
                        found: false,
                        error: 'Project context not set. Please ensure you have a project and version selected.'
                    });
                }
                
                // Check if we have a draft data flow in config that matches this flow
                const draftDataFlow = config?.configurable?.draft_data_flow;
                const isDraftForThisFlow = draftDataFlow && 
                    draftDataFlow.name === data_flow_name;

                let dataFlow;
                let fromDraft = false;

                if (isDraftForThisFlow) {
                    // Use the draft data flow (which includes unsaved changes)
                    dataFlow = draftDataFlow;
                    fromDraft = true;
                } else {
                    // Fetch the saved data flow from MongoDB
                    dataFlow = await mdbInterface.readDataFlow(project_name, project_version, data_flow_name);
                }
                
                if (!dataFlow) {
                    return JSON.stringify({
                        found: false,
                        message: `Data flow "${data_flow_name}" not found in project ${project_name} v${project_version}`
                    });
                }

                // Parse flow data if it's a JSON string
                let flowData = null;
                if (dataFlow.data && dataFlow.data.flow) {
                    if (typeof dataFlow.data.flow === 'string') {
                        flowData = JSON.parse(dataFlow.data.flow);
                    } else {
                        flowData = dataFlow.data.flow;
                    }
                }

                // Return comprehensive flow information
                const result = {
                    found: true,
                    name: dataFlow.name,
                    description: dataFlow.description || 'No description available',
                    flowType: dataFlow.data?.settings?.flowType || 'unknown',
                    executionEngine: dataFlow.data?.settings?.executionEngineType || 'unknown',
                    envVars: dataFlow.data?.envVars || {},
                    nodeCount: flowData?.nodes?.length || 0,
                    edgeCount: flowData?.edges?.length || 0,
                    nodes: flowData?.nodes || [],
                    edges: flowData?.edges || [],
                    fromDraft // Indicates if this data includes unsaved changes
                };

                return JSON.stringify(result, null, 2);

            } catch (error) {
                console.error('Error in get_data_flow:', error);
                return JSON.stringify({
                    found: false,
                    error: `Failed to retrieve data flow: ${error.message}`
                });
            }
        },
        {
            name: 'get_data_flow',
            description: `Retrieves detailed information about a specific data flow when you know the exact name. Use this tool when:
                - The user asks about a specific flow by name (e.g., "Tell me about the Customer Processing flow")
                - You need to get details about a flow before making changes
                - You want to understand the structure of a known flow

                DO NOT use this tool for searching or discovering flows - use search_data_flows for that.

                This tool returns:
                - Flow name and description
                - Flow type and execution engine
                - Environment variables
                - List of all nodes with their IDs, types, aliases, and descriptions
                - List of all edges (connections between nodes)
                - Node and edge counts

                - data_flow_name: Exact name of the data flow to retrieve (required)

                Output: JSON object with flow details or error message if not found.`,
            schema: z.object({
                data_flow_name: z.string().describe('Exact name of the data flow to retrieve')
            })
        }
    );
}

module.exports = { createGetDataFlowTool };
