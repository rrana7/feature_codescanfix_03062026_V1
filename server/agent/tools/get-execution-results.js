// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

/**
 * Create the get execution results tool
 * Allows agent to access execution results from a data flow test run
 * @returns {Tool} LangChain tool for getting execution results
 */
function createGetExecutionResultsTool() {
    return tool(
        async (_, config) => {
            try {
                const executionResults = config?.configurable?.execution_results;

                if (!executionResults) {
                    return 'No execution results are available. The user has not run this data flow yet, or the execution results were not provided. If the user is asking about execution results, let them know they need to run the data flow first.';
                }

                // Parse execution results if it's a string
                let results = executionResults;
                if (typeof executionResults === 'string') {
                    try {
                        results = JSON.parse(executionResults);
                    } catch (parseError) {
                        return 'Execution results are available but could not be parsed. The data may be in an unexpected format.';
                    }
                }

                // Build a structured summary of the results
                const nodeIds = Object.keys(results);
                
                if (nodeIds.length === 0) {
                    return 'Execution results are available but contain no node data.';
                }

                const summary = {
                    totalNodes: nodeIds.length,
                    nodes: nodeIds.map(nodeId => {
                        const nodeResult = results[nodeId];
                        return {
                            nodeId: nodeResult.nodeId,
                            alias: nodeResult.alias,
                            success: nodeResult.success,
                            rowCount: nodeResult.originalRowCount || nodeResult.data?.length || 0,
                            displayedRowCount: nodeResult.displayedRowCount || nodeResult.data?.length || 0,
                            truncated: nodeResult.truncated || false,
                            headers: nodeResult.headers || [],
                            sampleData: nodeResult.data?.slice(0, 3) || [] // Include first 3 rows as sample
                        };
                    })
                };

                return JSON.stringify(summary, null, 2);
                
            } catch (error) {
                console.error('Error in getExecutionResultsTool:', error);
                return 'Unable to retrieve execution results.';
            }
        },
        {
            name: 'get_execution_results',
            description: `Get the execution results from the most recent data flow test run. Use this tool when:
                - The user asks about the results of running a flow
                - The user wants to see what data was produced by specific nodes
                - The user asks "what are the results?" or "show me the output"
                - You need to understand what data is flowing through the pipeline
                
                This tool returns a summary of execution results including:
                - Total number of nodes that produced results
                - For each node: ID, alias, success status, row counts, headers, and sample data
                - Information about whether data was truncated for display
                
                The full detailed data for each node is also available in the results object.`,
            schema: z.object({})
        }
    );
}

module.exports = { createGetExecutionResultsTool };
