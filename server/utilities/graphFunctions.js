// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Performs a topological sort on the given nodes and edges.
 *
 * @param {Object} graph - The graph object containing nodes and edges.
 * @param {Array} graph.nodes - The list of nodes in the graph.
 * @param {Array} graph.edges - The list of edges in the graph.
 * @returns {Array} - The topologically sorted list of nodes with only id and type properties.
 * @throws {Error} - Throws an error if the graph contains a cycle.
 */
function topologicalSort(graph) {
    const { nodes, edges } = graph;

    // Maps for tracking
    const inDegree = new Map();
    const adjacencyList = new Map();

    // Initialize inDegree and adjacency list
    for (let node of nodes) {
        inDegree.set(node.id, 0);
        adjacencyList.set(node.id, []);
    }

    // Build the graph
    for (let edge of edges) {
        const { source, target } = edge;
        inDegree.set(target, inDegree.get(target) + 1);
        adjacencyList.get(source).push(target);
    }

    const queue = [];
    const sortedNodes = [];

    // Find all nodes with no incoming edges
    for (let [node, degree] of inDegree) {
        if (degree === 0) {
            queue.push(node);
        }
    }

    // Process nodes
    while (queue.length > 0) {
        const node = queue.shift();
        sortedNodes.push(nodes.find(n => n.id === node));

        for (let neighbor of adjacencyList.get(node)) {
            inDegree.set(neighbor, inDegree.get(neighbor) - 1);
            if (inDegree.get(neighbor) === 0) {
                queue.push(neighbor);
            }
        }
    }

    // Check if there was a cycle (not all nodes are processed)
    if (sortedNodes.length !== nodes.length) {
        throw new Error('Graph contains a cycle!');
    }

    // Only return array of id and type
    return sortedNodes.map(item => {
        return {
            id: item.id,
            type: item.type,
            props: item.data.props
        };
    });
}

/**
 * Returns a list of nodes that includes the node with the given nodeId and its connected predecessor nodes in topological order.
 *
 * @param {Object} graph - The graph object containing nodes and edges.
 * @param {Array} graph.nodes - The list of nodes in the graph.
 * @param {Array} graph.edges - The list of edges in the graph.
 * @param {string} nodeId - The ID of the node to get the predecessor nodes for.
 * @returns {Array} - The list of nodes that includes the node with nodeId and its connected predecessor nodes in topological order.
 */
function partialTopologicalSort(graph, nodeId) {
    // Get nodes and edges for current flow
    const { nodes, edges } = graph;

    // Maps for tracking
    const adjacencyList = new Map();

    // Initialize adjacency list
    for (let node of nodes) {
        adjacencyList.set(node.id, []);
    }

    // Build the graph
    for (let edge of edges) {
        const {
            source,
            target
        } = edge;
        adjacencyList.get(target).push(source);
    }

    const visited = new Set();
    const sortedNodes = [];

    // Recursive DFS function
    function dfs(nodeId) {
        visited.add(nodeId);

        for (let neighbor of adjacencyList.get(nodeId)) {
            if (!visited.has(neighbor)) {
                dfs(neighbor);
            }
        }

        sortedNodes.push(nodes.find(n => n.id === nodeId));
    }

    // Start DFS from the target node
    dfs(nodeId);

    // Only return array of id and type
    return sortedNodes.map(item => {
        return {
            id: item.id,
            type: item.type,
            props: item.data.props
        };
    });
}

/**
 * Helper function to get input data for a node
 * @param {Object} node - The current node
 * @param {Array} edges - Array of edges
 * @param {Array} sortedNodes - Topologically sorted nodes
 * @param {Object} executionResults - Object containing execution results
 * @returns {Object} - Input data for the node
 */
function getNodeInputData(node, edges, sortedNodes, executionResults) {
    const incomingEdges = edges.filter(edge => edge.target === node.id);

    return incomingEdges.reduce((obj, edge) => {
        const inputNode = sortedNodes.find(n => n.id === edge.source);
        const er = executionResults[inputNode.id];

        if (er && er.data) {
            const resultData = er.data;

            // Check if source is a decision-point node with branch results
            if (resultData.branchResults) {
                const handleId = edge.sourceHandle;
                const matchingBranch = Object.values(resultData.branchResults)
                    .find(br => br.handleId === handleId);

                if (matchingBranch && matchingBranch.active) {
                    obj[inputNode.id] = {
                        nodeId: resultData.nodeId,
                        alias: resultData.alias,
                        data: matchingBranch.data,
                        headers: matchingBranch.headers
                    };
                } else {
                    // Branch is inactive — signal skip
                    obj[inputNode.id] = {
                        nodeId: inputNode.id,
                        alias: inputNode.props?.alias,
                        skip: true
                    };
                }
            } else {
                obj[inputNode.id] = resultData;
            }
        } else {
            obj[inputNode.id] = { nodeId: inputNode.id, alias: inputNode.props?.alias };
        }
        return obj;
    }, {});
}

/**
 * Gets the highest node number from node IDs formatted as 'dndnode_#'
 * @param {Array} nodes - Array of node objects
 * @returns {number} Highest node number found
 */
function getHighestNodeNumber(nodes) {
    let highestNum = 0;
    nodes.forEach(node => {
        const match = node.id.match(/dndnode_(\d+)/);
        if (match) {
            const num = parseInt(match[1]);
            highestNum = Math.max(highestNum, num);
        }
    });
    return highestNum;
}

module.exports = {
    topologicalSort,
    partialTopologicalSort,
    getNodeInputData,
    getHighestNodeNumber
};
