// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

const path = require('path');

// Default props structure based on the provided list
const defaultProps = require(path.join(__dirname, '../data/nodeDefaultProperties.json'));

// Helper to get highest node number
const { getHighestNodeNumber } = require('./graphFunctions.js');

/**
 * Converts simplified JSON format to Vue Flow compatible JSON format.
 * 
 * @param {Object} simpleJson - Simplified JSON object containing flow definition
 * @param {string} simpleJson.name - Name of the flow
 * @param {string} simpleJson.description - Description of the flow
 * @param {Array} simpleJson.nodes - Array of node objects
 * @param {Array} simpleJson.edges - Array of edge objects
 * @returns {Object} Vue Flow compatible JSON object
 */
function simple2vueflow(simpleJson) {
    // Create the base flow data structure
    const flowData = {
        id: 0,
        flow: {
            nodes: [],
            edges: [],
            position: [0, 0],
            zoom: 1,
            viewport: { x: 0, y: 0, zoom: 0.5 }
        }
    };

    // Convert nodes
    flowData.flow.nodes = simpleJson.nodes.map((node, index) => {
        // Get default props for this node type
        const nodeDefaultProps = defaultProps[node.type] || {};
        
        return {
            id: node.id,
            type: node.type,
            position: { x: 0, y: 0 },
            initialized: false,
            data: {
                label: node.id,
                toolbarPosition: 'top',
                height: 125,
                width: 125,
                props: {
                    ...nodeDefaultProps,  // First spread default props
                    ...node.props         // Then spread custom props to override defaults
                },
                inputNodes: [] // Will be populated based on edges
            }
        };
    });

    // Convert edges
    flowData.flow.edges = simpleJson.edges.map((edge, index) => ({
        id: `vueflow__edge-${edge.source}-${edge.target}`,
        type: 'default',
        source: edge.source,
        target: edge.target,
        sourceHandle: null,
        targetHandle: null,
        data: {},
        label: ''
    }));

    // Update inputNodes based on edges
    updateInputNodes(flowData.flow.nodes, flowData.flow.edges);

    // Set flow ID based on highest node number
    flowData.id = getHighestNodeNumber(flowData.flow.nodes);

    return flowData;
}

/**
 * Updates inputNodes array for each node based on edges
 * @param {Array} nodes - Array of nodes
 * @param {Array} edges - Array of edges
 */
function updateInputNodes(nodes, edges) {
    const nodeMap = new Map(nodes.map(node => [node.id, node]));

    edges.forEach(edge => {
        const targetNode = nodeMap.get(edge.target);
        const sourceNode = nodeMap.get(edge.source);

        if (targetNode && sourceNode) {
            targetNode.data.inputNodes.push({
                title: sourceNode.id,
                value: {
                    id: sourceNode.id,
                    alias: sourceNode.data.props.alias || sourceNode.id,
                    type: sourceNode.type
                }
            });
        }
    });
}

module.exports = {
    simple2vueflow
};
