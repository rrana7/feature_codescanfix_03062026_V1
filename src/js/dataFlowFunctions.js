// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

import store from '@/store';
import klcService from '@/klcService';
import { useVueFlow } from '@vue-flow/core';
import { nextTick } from 'vue';
import nodeProps from '@/data/dataFlowNodeProperties.json';

/**
 * Calculates the maximum node ID number from an array of nodes.
 * Parses node IDs with format "dndnode_{number}" and returns the highest number found.
 * Returns 0 if no valid node IDs are found.
 * 
 * @param {Array} nodes - Array of node objects with id property
 * @returns {number} - Maximum node ID number found, or 0
 */
export function calculateMaxNodeId(nodes) {
    if (!nodes || !Array.isArray(nodes) || nodes.length === 0) {
        return 0;
    }
    
    const nodeIdPattern = /^dndnode_(\d+)$/;
    let maxId = 0;
    
    for (const node of nodes) {
        if (node && node.id) {
            const match = node.id.match(nodeIdPattern);
            if (match) {
                const idNumber = parseInt(match[1], 10);
                if (idNumber > maxId) {
                    maxId = idNumber;
                }
            }
        }
    }
    
    return maxId;
}

/**
 * Define properties that should be automatically handled by the system (not shown to users).
 * These are VueFlow UI/Layout properties and system properties.
 */
export const AUTO_HANDLED_PROPERTIES = new Set([
    'position.x', 'position.y', 'position',
    'toolbarPosition', 'height', 'width',
    'validated', 'label', 'id', 'type',
    'selected', 'dragging', 'dimensions',
    'parentNode', 'extent', 'zIndex',
    'data', 'props', 'inputNodes', 'node',
    'sourceName', 'enablePagination', 'pageSize',
    'authenticated', 'rateLimitPerMinute', 'rateLimit',
    'targetNode', 'name'
]);

/**
 * Checks if a property should be automatically handled (hidden from user).
 * @param {string} property - The property name to check
 * @returns {boolean} - True if property should be auto-handled
 */
export function isAutoHandledProperty(property) {
    return AUTO_HANDLED_PROPERTIES.has(property);
}

/**
 * Clear cached PDFs from all agent nodes
 * Called when flow structure changes to force regeneration
 */
export function clearAllCachedPDFs() {
    const vueFlowId = store.state.vueFlowInstanceId;
    if (!vueFlowId) return;

    const { getNodes, updateNode } = useVueFlow(vueFlowId);
    const nodes = getNodes.value;

    nodes.forEach(node => {
        // Clear cached outputs from agent nodes
        if (node.type === 'agent' && node.data?.props?.cachedPDF) {
            const updatedProps = { ...node.data.props };
            delete updatedProps.cachedPDF;
            updatedProps.personaUpdatedFlag = false;

            updateNode(node.id, {
                data: {
                    ...node.data,
                    props: updatedProps
                }
            });
        }
    });

    console.log('[Data Flow] Cleared all cached PDFs due to flow changes');
}

/**
 * Clear cached PDFs only from agent nodes that are downstream of a given node.
 * Used when a node is deleted so only affected agents lose their cache, not all of them.
 *
 * @param {string} nodeId - The ID of the node being removed
 */
function clearCachedPDFsDownstreamOf(nodeId) {
    const vueFlowId = store.state.vueFlowInstanceId;
    if (!vueFlowId) return;

    const { getNodes, getEdges, updateNode } = useVueFlow(vueFlowId);
    const edges = getEdges.value;

    // BFS: collect every node reachable downstream from nodeId
    const downstream = new Set();
    const queue = [nodeId];
    while (queue.length) {
        const current = queue.shift();
        for (const edge of edges) {
            if (edge.source === current && !downstream.has(edge.target)) {
                downstream.add(edge.target);
                queue.push(edge.target);
            }
        }
    }

    // Only clear agent nodes that depend on the deleted node
    for (const node of getNodes.value) {
        if (node.type === 'agent' && downstream.has(node.id) && node.data?.props?.cachedPDF) {
            const updatedProps = { ...node.data.props };
            delete updatedProps.cachedPDF;
            updatedProps.personaUpdatedFlag = false;
            updateNode(node.id, { data: { ...node.data, props: updatedProps } });
        }
    }

    console.log(`[Data Flow] Cleared cached PDFs downstream of deleted node ${nodeId}`);
}

/**
 * Checks if a change represents a node deletion.
 * @param {Object} change - The change object to check
 * @returns {boolean} - True if this is a node deletion
 */
export function isNodeDeletion(change) {
    return change.changeType === 'delete' || change.changeType === 'remove';
}

/**
 * Checks if a change represents a node creation.
 * @param {Object} change - The change object to check
 * @returns {boolean} - True if this is a node creation
 */
export function isNodeCreation(change) {
    return change.changeType === 'create';
}

/**
 * Retrieves the VueFlow instance associated with a given ID.
 *
 * @param {string} id - The ID of the VueFlow instance.
 * @returns {Object} - The VueFlow instance.
 */
function getVueFlowInstance(id) {
    return useVueFlow(id);
}

/**
 * Loads flow data into the VueFlow instance.
 * If the provided flow data is falsy, it defaults to an empty dataset.
 *
 * @param {Object} flowData - The flow data to be loaded. Should contain nodes, edges, position, zoom, and viewport properties.
 * @returns {void}
 */
export async function loadDataFlow(flowData, reformat) {
    // Trigger canvas reset to prevent auto-save during load
    store.commit('triggerCanvasReset');
    
    // Lock the UI
    store.commit('setLoading', true);

    let vueFlowId = store.state.vueFlowInstanceId;

    // Wait for vueFlowId if not available, retry up to 10 times
    let attempts = 0;
    while (!vueFlowId && attempts < 10) {
        await wait(200); // wait for 200ms between attempts
        vueFlowId = store.state.vueFlowInstanceId;
        attempts++;
    }

    if (!vueFlowId) {
        console.error('Failed to get VueFlow instance ID after 10 attempts.');
        store.commit('setLoading', false);
        return;
    }

    const vfi = useVueFlow(vueFlowId);

    // Reset back to default state
    vfi.$reset();
    await wait(250);

    // If flowData is falsy, default it to a predefined dataset
    if (!flowData) {
        flowData = {
            nodes: [],
            edges: [],
            position: [0, 0],
            zoom: 1,
            viewport: { x: 0, y: 0, zoom: 1 }
        };
    }

    // Deep copy the flowData to avoid mutations
    const flowDataCopy = JSON.parse(JSON.stringify(flowData));

    // Validate nodes and edges
    const nodeIds = new Set(flowDataCopy.nodes.map(node => node.id));
    const validEdges = flowDataCopy.edges.filter(edge => {
        edge['markerEnd'] = { type: 'arrowclosed', width: 20, height: 20 };
        edge['type'] =  'custom';
        const isValid = nodeIds.has(edge.source) && nodeIds.has(edge.target);
        if (!isValid) {
            console.warn(`Invalid edge: ${ edge.id } with source: ${ edge.source } and target: ${ edge.target }`);
        }
        return isValid;
    });

    flowDataCopy.edges = validEdges;

    // Load the flowData into the VueFlow instance
    vfi.fromObject(flowDataCopy);
    
    // Wait for Vue to process the data and render the canvas
    await wait(100);

    // Reformat if desired
    if (reformat) {
        await alignNodesLeftToRight();
        // saveCurrentDataFlow();
    }

    // Unlock the UI
    store.commit('setLoading', false);
}

/**
 * Saves the current state of the data flow to the server.
 * This function retrieves the current state of the VueFlow instance, converts it to a JSON object,
 * and sends the data to the server. It also shows success or error alerts based on the outcome.
 * 
 * @param {boolean} silenceAlert - If true, suppresses the success alert.
 * @returns {Promise<Object>} - Returns an object with success status and optional conflict information.
 */
export async function saveCurrentDataFlow() {
    const { projectName, projectVersion, dataFlowName, dataFlowDescription, dataFlowNodeId, dataFlowEnvVars, dataFlowSettings, dataFlowApiSettings, vueFlowInstanceId, dataFlowUpdatedAt, overrideDataFlow, dataFlowOriginalVersionId } = store.state;

    // Get the VueFlow instance associated with the current ID
    const vfi = useVueFlow(vueFlowInstanceId);

    // Turn Vue flow into JSON and store
    const dataFlow = {
        name: dataFlowName,
        description: dataFlowDescription,
        data: {
            id: dataFlowNodeId,
            envVars: dataFlowEnvVars,
            settings: dataFlowSettings,
            apiSettings: dataFlowApiSettings,
            flow: JSON.stringify(vfi.toObject())
        },
        updatedAt: dataFlowUpdatedAt,
        overrideDataFlow: overrideDataFlow,
        originalVersionId: dataFlowOriginalVersionId
    };

    // Push data to the server
    const res = await klcService.saveDataFlow(projectName, projectVersion, dataFlow);
    
    // Handle conflict response
    if (res.conflict && res.conflictInfo) {
        return {
            success: false,
            conflict: true,
            conflictInfo: res.conflictInfo,
            flowData: dataFlow  // Include flow data for potential save-as-new operation
        };
    }
    
    return res;
}

/**
 * Downloads the current data flow configuration by first retrieving state information 
 * from a store, then using a VueFlow instance to generate a JSON representation of the flow,
 * and finally passing this data along with project details to a service for download.
 * 
 * This function operates asynchronously and does not return any value.
 * 
 * @returns {Promise<void>} - A promise that resolves when the function has completed execution.
 */
export async function downloadCurrentDataFlow() {
    // Extract required state information for the data flow
    const { projectName, projectVersion, dataFlowName, dataFlowDescription, vueFlowInstanceId } = store.state;

    // Retrieve the VueFlow instance using the stored instance ID
    const vfi = useVueFlow(vueFlowInstanceId);

    // Create an object representing the data flow, serializing the VueFlow instance to JSON
    const dataFlow = {
        name: dataFlowName,
        description: dataFlowDescription,
        flow: JSON.stringify(vfi.toObject())
    };

    // Use a service to download the data flow, passing relevant project and data flow details
    await klcService.downloadDataFlow(projectName, projectVersion, dataFlowName, dataFlow);
    return;
}

/**
 * Retrieves the current data flow configuration as an object. This function gathers data from
 * the store state, including the VueFlow instance, and constructs a structured object representing
 * the data flow, which is then returned.
 * 
 * The object includes names, descriptions, and a JSON representation of the VueFlow data.
 *
 * @returns {Object} - An object containing the current data flow configuration.
 */
export async function getCurrentDataFlow() {
    // Extract required state information for the data flow
    const { dataFlowName, dataFlowDescription, dataFlowNodeId, vueFlowInstanceId, dataFlowEnvVars, dataFlowSettings, dataFlowApiSettings } = store.state;

    // Retrieve the VueFlow instance using the stored instance ID
    const vfi = useVueFlow(vueFlowInstanceId);

    // Construct an object representing the data flow, including a serialized JSON of the VueFlow instance
    const dataFlow = {
        name: dataFlowName,
        description: dataFlowDescription,
        data: {
            id: dataFlowNodeId,
            envVars: dataFlowEnvVars,
            settings: dataFlowSettings,
            apiSettings: dataFlowApiSettings,
            flow: JSON.stringify(vfi.toObject())
        }
    };

    // Return the constructed data flow object
    return dataFlow;
}

/**
 * Updates the data of a specific node within a VueFlow instance.
 *
 * @param {string} nodeId - The ID of the node to update.
 * @param {Object} nodeData - The new data to set for the node.
 */
export function updateNodeData(nodeId, nodeData = {}) {
    if (nodeId && nodeData) {
        const vueFlowId = store.state.vueFlowInstanceId;
        const vfi = getVueFlowInstance(vueFlowId);
        vfi.updateNodeData(nodeId, nodeData);
        
        // Explicitly mark as having unsaved changes and trigger draft save
        // This ensures property updates are captured even if onNodesChange doesn't fire
        const { projectName, projectVersion, dataFlowName } = store.state;
        if (projectName && projectVersion && dataFlowName) {
            store.commit('setUnsavedChanges', true);
            
            // Get current flow data and save as draft
            setTimeout(() => {
                const flowData = vfi.toObject();
                if (flowData && (flowData.nodes?.length || flowData.edges?.length)) {
                    store.commit('saveDraftDataFlow', {
                        projectName,
                        projectVersion,
                        dataFlowName,
                        flowData
                    });
                }
            }, 1000);
        }
    }
}

/**
 * Updates edge labels for all outgoing edges from a decision-point node.
 * Derives labels from branch conditions so the edge displays the evaluated condition.
 *
 * @param {string} nodeId - The decision-point node ID.
 * @param {Object} nodeProps - The node's props containing branches and defaultBranch.
 */
export function updateDecisionPointEdgeLabels(nodeId, nodeProps) {
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = getVueFlowInstance(vueFlowId);
    const edges = vfi.edges.value || [];
    const branches = nodeProps.branches || [];

    for (const edge of edges) {
        if (edge.source !== nodeId) continue;

        const handleId = edge.sourceHandle;
        let branchLabel;

        if (handleId === 'branch-default') {
            branchLabel = 'Default';
        } else {
            const branchIndex = parseInt((handleId || '').replace('branch-', ''));
            const branch = branches[branchIndex];
            branchLabel = branch?.label || '';
        }

        edge.data = { ...edge.data, branchLabel };
    }

    // Force Vue Flow to recalculate edge positions after handle changes
    setTimeout(() => {
        vfi.updateNodeInternals(nodeId);
    });
}

/**
 * Updates the data flow environment variables and triggers draft save.
 *
 * @param {Object} envVars - The environment variables object to set.
 */
export function updateDataFlowEnvVars(envVars = {}) {
    // Update the store with new environment variables
    store.commit('setDataFlowEnvVars', envVars);

    // Explicitly mark as having unsaved changes and trigger draft save
    const { projectName, projectVersion, dataFlowName, vueFlowInstanceId } = store.state;
    if (projectName && projectVersion && dataFlowName && vueFlowInstanceId) {
        store.commit('setUnsavedChanges', true);

        // Get current flow data and save as draft
        setTimeout(() => {
            const vfi = getVueFlowInstance(vueFlowInstanceId);
            const flowData = vfi.toObject();
            if (flowData && (flowData.nodes?.length || flowData.edges?.length)) {
                store.commit('saveDraftDataFlow', {
                    projectName,
                    projectVersion,
                    dataFlowName,
                    flowData
                });
            }
        }, 1000);
    }
}

/**
 * Updates the data flow API settings and triggers draft save.
 *
 * @param {Object} apiSettings - The API settings object to set.
 */
export function updateDataFlowApiSettings(apiSettings = {}) {
    // Update the store with new API settings
    store.commit('setDataFlowApiSettings', apiSettings);

    // Explicitly mark as having unsaved changes and trigger draft save
    const { projectName, projectVersion, dataFlowName, vueFlowInstanceId } = store.state;
    if (projectName && projectVersion && dataFlowName && vueFlowInstanceId) {
        store.commit('setUnsavedChanges', true);

        // Get current flow data and save as draft
        setTimeout(() => {
            const vfi = getVueFlowInstance(vueFlowInstanceId);
            const flowData = vfi.toObject();
            if (flowData && (flowData.nodes?.length || flowData.edges?.length)) {
                store.commit('saveDraftDataFlow', {
                    projectName,
                    projectVersion,
                    dataFlowName,
                    flowData
                });
            }
        }, 1000);
    }
}

/**
 * Applies multiple AI-suggested changes to the VueFlow instance in a single bulk update.
 * This function modifies the current flow data and reloads it into VueFlow.
 *
 * @param {Array} changes - Array of change objects with { nodeId, property, newValue, changeType, nodeType?, position? }
 * @param {Array} edges - Optional array of edge objects with { sourceNodeId, targetNodeId, reasoning }
 * @returns {Promise<boolean>} - Returns true if changes were applied successfully, false otherwise
 */
export async function applyAIChangesToFlow(changes, edges = []) {
    try {
        // Get current flow data
        const currentFlow = await getCurrentDataFlow();
        const flowData = JSON.parse(currentFlow.data.flow);
        
        // Track whether we added any new nodes (for alignment)
        let hasNewNodes = false;
        
        // Apply each change to the flow data
        for (const change of changes) {
            const { nodeId, property, newValue, changeType, nodeType, position } = change;
            
            // Find the node in the flow
            const nodeIndex = flowData.nodes.findIndex(node => node.id === nodeId);
            
            // Handle node creation - either explicit 'create' or 'add' when node doesn't exist
            if (changeType === 'create' || (changeType === 'add' && nodeIndex === -1)) {
                // Handle node creation                
                // Mark that we have new nodes for alignment
                hasNewNodes = true;
                
                // Create new node with VueFlow structure
                const newNode = {
                    id: nodeId,
                    type: nodeType || 'input-database', // Default node type if not specified
                    position: position || { x: 100, y: 100 }, // Default position if not specified
                    data: {
                        label: nodeId,
                        toolbarPosition: 'top',
                        height: nodeType === 'process' ? 300 : 125,
                        width: nodeType === 'process' ? 200 : 125,
                        props: {
                            alias: nodeId,
                            validated: true
                        }
                    }
                };
                
                // If there's a property and newValue, set it on the new node
                if (property && newValue !== undefined) {
                    // Parse JSON strings for object properties (like targetNode, sourceName)
                    let parsedValue = newValue;
                    if (typeof newValue === 'string' && (property === 'targetNode' || property === 'sourceName' || property === 'columnMapping')) {
                        try {
                            parsedValue = JSON.parse(newValue);
                        } catch (e) {
                            // If parsing fails, use the original value
                            parsedValue = newValue;
                        }
                    }
                    
                    if (property.includes('.')) {
                        // Handle nested properties
                        const propertyPath = property.split('.');
                        let target = newNode;
                        
                        for (let i = 0; i < propertyPath.length - 1; i++) {
                            const pathPart = propertyPath[i];
                            if (!target[pathPart]) {
                                target[pathPart] = {};
                            }
                            target = target[pathPart];
                        }
                        
                        const finalProperty = propertyPath[propertyPath.length - 1];
                        target[finalProperty] = parsedValue;
                    } else {
                        // Handle direct properties
                        if (property === 'alias' || property === 'label') {
                            newNode.data.props.alias = parsedValue;
                            newNode.data.label = parsedValue;
                        } else {
                            newNode.data.props[property] = parsedValue;
                        }
                    }
                }
                
                // Add the new node to the flow
                flowData.nodes.push(newNode);
                continue;
            }
            

            const node = flowData.nodes[nodeIndex];
            
            // Ensure the node has the correct data structure for VueFlow
            if (!node.data) {
                node.data = {};
            }
            if (!node.data.props) {
                node.data.props = {};
            }
            
            // Apply the change based on the change type
            switch (changeType) {
                case 'modify':
                case 'configure':
                case 'add':
                    // Update existing property values or add new ones
                    
                    // Parse JSON strings for object properties (like targetNode, sourceName, columnMapping)
                    let parsedValue = newValue;
                    if (typeof newValue === 'string' && (property === 'targetNode' || property === 'sourceName' || property === 'columnMapping')) {
                        try {
                            parsedValue = JSON.parse(newValue);
                        } catch (e) {
                            // If parsing fails, use the original value
                            parsedValue = newValue;
                        }
                    }
                    
                    if (property.includes('.')) {
                        // Handle nested properties like 'props.queryText' or 'data.queryText'
                        const propertyPath = property.split('.');
                        let target = node;
                        
                        // Navigate to the target object
                        for (let i = 0; i < propertyPath.length - 1; i++) {
                            const pathPart = propertyPath[i];
                            if (!target[pathPart]) {
                                target[pathPart] = {};
                            }
                            target = target[pathPart];
                        }
                        
                        // Set the final property
                        const finalProperty = propertyPath[propertyPath.length - 1];
                        target[finalProperty] = parsedValue;
                    } else {
                        // Handle direct properties - VueFlow properties are in 'data.props'
                        if (property === 'alias' || property === 'label') {
                            node.data.props.alias = parsedValue;
                            // Also update the node label for VueFlow display
                            node.data.label = parsedValue;
                        } else {
                            // Default to setting the property in data.props (VueFlow structure)
                            node.data.props[property] = parsedValue;
                        }
                    }
                    break;
                    
                case 'delete':
                case 'remove':
                    // Check if we're removing the entire node or just a property
                    if (!property || property === 'node') {
                        // Remove the entire node and its connected edges
                        // Remove the node from the nodes array
                        flowData.nodes = flowData.nodes.filter(n => n.id !== nodeId);
                        
                        // Remove all edges connected to this node
                        flowData.edges = flowData.edges.filter(edge => 
                            edge.source !== nodeId && edge.target !== nodeId
                        );
                    } else {
                        // Remove just a specific property
                        if (property.includes('.')) {
                            const propertyPath = property.split('.');
                            let target = node;
                            
                            for (let i = 0; i < propertyPath.length - 1; i++) {
                                target = target[propertyPath[i]];
                                if (!target) break;
                            }
                            
                            if (target) {
                                const finalProperty = propertyPath[propertyPath.length - 1];
                                delete target[finalProperty];
                            }
                        } else {
                            delete node.data.props[property];
                        }
                    }
                    break;
                    
                default:
            }
            
            // Log the change for debugging
        }

        // Handle edge creation if edges are provided
        if (edges && edges.length > 0) {
            // Initialize edges array if it doesn't exist
            if (!flowData.edges) {
                flowData.edges = [];
            }

            for (const edge of edges) {
                const { sourceNodeId, targetNodeId, reasoning } = edge;
                
                // Validate that both source and target nodes exist
                const sourceExists = flowData.nodes.some(node => node.id === sourceNodeId);
                const targetExists = flowData.nodes.some(node => node.id === targetNodeId);

                if (!sourceExists || !targetExists) {
                    continue;
                }
                
                // Check if edge already exists
                const edgeExists = flowData.edges.some(e => 
                    e.source === sourceNodeId && e.target === targetNodeId
                );
                
                
                // Validate connection using existing validation function (pass flowData for validation)
                const isValid = isValidConnection({ source: sourceNodeId, target: targetNodeId }, flowData);
                
                
                // Create the edge with proper VueFlow structure
                const newEdge = {
                    id: `vueflow__edge-${sourceNodeId}-${targetNodeId}`,
                    type: 'custom',
                    source: sourceNodeId,
                    target: targetNodeId,
                    sourceHandle: null,
                    targetHandle: null,
                    data: {},
                    label: '',
                    markerEnd: { type: 'arrowclosed', width: 20, height: 20 }
                };
                
                flowData.edges.push(newEdge);
            }
        }

        // Pre-calculate positions if we added new nodes to avoid flashing effect
        if (hasNewNodes) {
            const projectType = store.state.projectType;
            const positions = calculateNodePositions(flowData.nodes, flowData.edges, projectType);
            
            // Apply calculated positions to flowData nodes before loading
            for (let node of flowData.nodes) {
                const calculatedPosition = positions.get(node.id);
                if (calculatedPosition) {
                    node.position = calculatedPosition;
                }
            }
        }

        // Load the flow data - no need to reformat since positions are already calculated
        await loadDataFlow(flowData, false);
        
        // Brief wait for VueFlow to process the loaded data
        await wait(50);
        
        // Force update all modified nodes to ensure UI reflects changes
        const vueFlowId = store.state.vueFlowInstanceId;
        const vfi = useVueFlow(vueFlowId);
        
        // Create a set of modified node IDs from changes
        const modifiedNodeIds = new Set(changes.map(change => change.nodeId));
        
        // For each modified node, explicitly update its data to trigger reactivity
        for (const nodeId of modifiedNodeIds) {
            const flowNode = flowData.nodes.find(n => n.id === nodeId);
            if (flowNode && flowNode.data) {
                vfi.updateNodeData(nodeId, flowNode.data);
            }
        }
        
        // Initialize sourceName for all nodes that need it after flow is loaded
        // This ensures that both new nodes and existing nodes with new connections get proper sourceName
        const nodeTypesWithSourceName = [
            'output-database', 'output-file', 'transform', 'filter', 'decision-table', 'replicate'
        ];
        
        // Wait a moment for updates to process
        await wait(50);
        
        // Initialize sourceName for all relevant nodes
        for (const node of flowData.nodes) {
            if (nodeTypesWithSourceName.includes(node.type)) {
                initializeNodeData(node.id);
            }
        }
        
        // Recalculate and update the node ID counter based on all nodes in the flow
        // This ensures the counter is accurate after AI creates nodes
        const maxNodeId = calculateMaxNodeId(flowData.nodes);
        store.state.dataFlowNodeId = maxNodeId;

        // Save the modified flow as a draft and mark as having unsaved changes
        const projectName = store.state.projectName;
        const projectVersion = store.state.projectVersion;
        const dataFlowName = store.state.dataFlowName;
        
        store.commit('saveDraftDataFlow', {
            projectName,
            projectVersion,
            dataFlowName,
            flowData
        });

        return true;
    } catch (error) {
        console.error('Error applying AI changes to flow:', error);
        return false;
    }
}

/**
 * Duplicates a node in VueFlow by its ID, removing connections/edges and assigning a new ID.
 * The duplicated node will have its x and y positions incremented by 20 units and the same type as the original.
 *
 * @param {string} nodeId - The ID of the node to be duplicated.
 * @returns {void}
 */
export function duplicateNode(nodeId) {
    // Get the VueFlow instance associated with the current ID
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = useVueFlow(vueFlowId);

    // Find the node to be duplicated
    const nodeToDuplicate = vfi.findNode(nodeId);

    if (!nodeToDuplicate) {
        console.error(`Node with ID ${nodeId} not found.`);
        return;
    }

    // Generate a new ID for the duplicated node
    const newNodeId = store.getters.getDataFlowId;

    // Create a deep copy of the node data to avoid mutating the original node's data
    const deepCopiedData = JSON.parse(JSON.stringify(nodeToDuplicate.data));

    // Create the duplicated node data
    const duplicatedNode = {
        ...nodeToDuplicate,
        id: newNodeId, // Assign new ID
        type: nodeToDuplicate.type, // Maintain the same type as the original
        position: {
            x: nodeToDuplicate.position.x + 200,
            y: nodeToDuplicate.position.y
        }, // Increment position by 50 units
        data: deepCopiedData, // Duplicate node data
        selected: false
    };

    // Clear the value of alias and reset validation
    duplicatedNode.data.props.alias = "";
    duplicatedNode.data.props.validated = false;

    // The duplicate gets a new ID and has never been run — strip any inherited cache
    // so it doesn't falsely return the original node's cached output.
    // The original node's cache is intentionally left untouched.
    if (duplicatedNode.data.props.cachedPDF) {
        delete duplicatedNode.data.props.cachedPDF;
    }
    duplicatedNode.data.props.personaUpdatedFlag = false;

    // Add the duplicated node to VueFlow
    vfi.addNodes([duplicatedNode]);
}

/**
 * Deletes a node from VueFlow by its ID.
 *
 * @param {string} nodeId - The ID of the node to be removed.
 * @returns {void}
 */
export function deleteNode(nodeId) {
    // Get the VueFlow instance associated with the current ID
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = useVueFlow(vueFlowId);

    // Clear caches only for agent nodes downstream of the deleted node.
    // Must be called before removeNodes so the edges are still present for traversal.
    clearCachedPDFsDownstreamOf(nodeId);

    // Call the removeNodes function to delete the node with the specified ID
    vfi.removeNodes([nodeId]);
}

/**
 * Checks if any other node has the same property value as the given node
 * 
 * @param {string} nodeId - The ID of the node to compare against
 * @param {string} propName - The property name to check
 * @param {any} propValue - The value to compare
 * 
 * @returns {boolean} - Returns true if another node has the same property value, false otherwise
 */
export function findNodePropValue(nodeId, propName, propValue) {
    // Get the VueFlow instance associated with the current ID
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = useVueFlow(vueFlowId);

    // Get the list of nodes
    const nodes = vfi.nodes.value;

    // Loop over the nodes and check for matching property value
    for (let node of nodes) {
        if (node.data.props && node.data.props.validated) {
            if (node.id !== nodeId && node.data.props[propName] === propValue) {
                return true;
            }
        }
    }

    return false;
}

/**
 * Checks if a connection between a source and target node is valid
 * 
 * @param {Object} param - The parameter object
 * @param {string} param.source - The ID of the source node
 * @param {string} param.target - The ID of the target node
 * 
 * @returns {boolean} - Returns true if the connection is valid, false otherwise
 */
export function isValidConnection({ source, target }, flowData = null) {
    let edges, targetNode, sourceNode;

    if (flowData) {
        // Use flowData when provided (for validating before nodes are loaded into VueFlow)
        edges = flowData.edges || [];
        targetNode = flowData.nodes.find(node => node.id === target);
        sourceNode = flowData.nodes.find(node => node.id === source);
    } else {
        // Get the VueFlow instance associated with the current ID
        const vueFlowId = store.state.vueFlowInstanceId;
        const vfi = useVueFlow(vueFlowId);

        // Retrieve current edges and target node data
        edges = vfi.edges.value || [];
        targetNode = vfi.findNode(target);
        sourceNode = vfi.findNode(source);
    }


    // Connection already exist between these 2 nodes?
    const isAlreadyConnected = edges.some((edge) => edge.source === source && edge.target === target);
    if (isAlreadyConnected) {
        return false;
    }

    // Agent nodes with document output mode are terminal — cannot be a source
    if (sourceNode && sourceNode.type === 'agent') {
        const outputMode = sourceNode.data?.props?.outputMode;
        if (!outputMode || outputMode !== 'tabular') {
            return false;
        }
    }

    // Check if the target node already has the maximum number of connections
    const existingInputs = edges.filter(edge => edge.target === target);
    const maxInputs = nodeProps[targetNode.type].maxInputConnections;

    return existingInputs.length < maxInputs;
}

/**
 * Returns an array of connected input nodes for a given Vue Flow node ID.
 *
 * @param {string} nodeId - The ID of the Vue Flow node to check for connected inputs.
 * @returns {Array} - An array of connected input nodes with titles and values.
 */
export function getConnectedInputs(nodeId) {
    // Get the VueFlow instance associated with the current ID
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = useVueFlow(vueFlowId);

    // Initialize the array to hold connected inputs
    const connectedInputs = [];

    // Get all edges connected to the node where the node is the target
    const inputEdges = vfi.getConnectedEdges(nodeId).filter(edge => edge.target === nodeId);

    // Process each edge to extract the source node information
    for (const edge of inputEdges) {
        const sourceNode = edge.sourceNode;
        const alias = (sourceNode.data.props || {}).alias || sourceNode.id;
        connectedInputs.push({
            title: alias,
            value: {
                id: sourceNode.id,
                alias: alias,
                type: sourceNode.type
            }
        });
    }

    // Return the array of connected input nodes
    return connectedInputs;
}

/**
 * Performs a topological sort on the given nodes and edges.
 *
 * @returns {Array} - The topologically sorted list of nodes with only id and type properties.
 * @throws {Error} - Throws an error if the graph contains a cycle.
 */
export function topologicalSort() {
    // Get nodes and edges for current flow
    const { nodes, edges } = getNodesAndEdges();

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
        const {
            source,
            target
        } = edge;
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
 * @param {string} nodeId - The ID of the node to get the predecessor nodes for.
 * @returns {Array} - The list of nodes that includes the node with nodeId and its connected predecessor nodes in topological order.
 */
export function partialTopologicalSort(nodeId) {
    // Get nodes and edges for current flow
    const { nodes, edges } = getNodesAndEdges();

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
 * Retrieves the nodes and edges from the current VueFlow instance.
 *
 * @returns {Object} An object containing the nodes and edges.
 *   - {Array} nodes - The array of nodes.
 *   - {Array} edges - The array of edges.
 */
export function getNodesAndEdges() {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;
    
    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);

    // Get the project type from the Vuex store state (converted to lowercase)
    const projectType = store.state.projectType.toLowerCase();

    // Get the nodes and edges from the VueFlow instance
    const nodes = vfi.nodes.value;
    const edges = vfi.edges.value;

    // If the project type is 'rules', filter out nodes of type 'process'
    if (projectType === 'rules') {
        const nonProcessNodes = nodes.filter(node => node.type !== 'process');
        return { nodes: nonProcessNodes, edges };
    }

    // For other project types, return the original nodes and edges
    return { nodes, edges };
}

/**
 * Executes nodes in the VueFlow graph by running all dependent nodes up to a specified node.
 *
 * @param {string} [nodeId] - The ID of the node to execute up to. If not specified, all nodes will be executed.
 * @returns {Promise<void>} - Returns a promise that completes once the nodes have been executed.
 */
export async function executeDataFlow(nodeId) {
    // Compile project and data flow name;
    const { projectType, projectName, projectVersion, dataFlowName, dataFlowEnvVars, dataFlowSettings } = store.state;

    // Execution engine granularity
    const executionEngineLevel = dataFlowSettings.executionEngineLevel;

    if (executionEngineLevel === 'flow') {
        // Clear previous execution results from the store
        store.commit('clearExecutionResults');

        // Perform topological sort on nodes and edges
        let sortedNodes;
        if (nodeId) {
            sortedNodes = partialTopologicalSort(nodeId);
        } else {
            sortedNodes = topologicalSort();
        }

        // Compile current vue flow data in memory
        const draftDataFlow = await getCurrentDataFlow();

        // Set last node
        draftDataFlow.data.lastNode = nodeId;

        // Start the execution
        const startResponse = await klcService.startDataFlowExecution(projectType, projectName, projectVersion, dataFlowName, draftDataFlow);

        if (!startResponse.success) {
            console.error('Failed to start execution:', startResponse.error);
            return;
        }

        // Keep track of nodes we've already fetched results for
        const processedNodes = new Set();

        // Define polling intervals - get max polls from env variable or default to 50
        const MAX_NUM_POLLS = parseInt(process.env.MAX_POLL_COUNT) || 50;
        const INITIAL_POLL_INTERVAL = 10000;  // 10 seconds
        const ACTIVE_POLL_INTERVAL = 5000;    // 5 seconds
        let currentPollInterval = INITIAL_POLL_INTERVAL;

        // Initial pause before we start polling
        await wait(ACTIVE_POLL_INTERVAL);

        // Poll for status and update progress
        for (let i = 0; i < MAX_NUM_POLLS; i++) {
            let statusResponse;
            if (startResponse.jobStatus === 'COMPLETED') {
                statusResponse = { success: true, status: 'SUCCEEDED', executedNodes: startResponse.nodes };
            } else {
                statusResponse = await klcService.checkDataFlowStatus(projectName, projectVersion, dataFlowName, startResponse.jobReference);
            }

            if (!statusResponse.success) {
                console.error('Failed to check status:', statusResponse.error);
                // Process any executed nodes one time before exiting
                if (statusResponse.executedNodes && Array.isArray(statusResponse.executedNodes)) {
                    for (const node of statusResponse.executedNodes) {
                        await processNodeAndChildren(node);
                    }
                }
                
                break;
            }

            // If we have executed nodes, switch to faster polling
            if (statusResponse.executedNodes?.length > 0) {
                currentPollInterval = ACTIVE_POLL_INTERVAL;
            }

            // Helper function to recursively process nodes and their children
            const processNodeAndChildren = async (node) => {
                // Skip if we already processed this node
                if (processedNodes.has(`${node.dataFlowName}-${node.id}`)) {
                    return;
                } else {
                    // Reset poll counter after getting new data
                    i = 0;
                }

                // Fetch results for this node
                const updNode = { nodeId: node.id, nodeName: node.name, nodeType: node.type, dataFlowName: node.dataFlowName };
                const nodeResult = await klcService.getDataFlowResults(projectName, projectVersion, dataFlowName, startResponse.jobReference, updNode);

                if (nodeResult.success) {
                    store.commit('addExecutionResult', nodeResult.results);
                    processedNodes.add(`${node.dataFlowName}-${node.id}`);
                    if (dataFlowName === node.dataFlowName) store.commit('setSelectedExecutionResult', node.id);
                } else {
                    console.error(`Failed to get results for node ${node.id}:`, nodeResult.error);
                }

                // Process child nodes if they exist
                if (node.childNodes && Array.isArray(node.childNodes)) {
                    for (const childNode of node.childNodes) {
                        await processNodeAndChildren(childNode);
                    }
                }
            }

            // Process any newly executed nodes
            if (statusResponse.executedNodes && Array.isArray(statusResponse.executedNodes)) {
                for (const node of statusResponse.executedNodes) {
                    await processNodeAndChildren(node);
                }
            }

            if (statusResponse.status === 'SUCCEEDED' || statusResponse.status === 'FAILED') {
                // If flow failed, ensure we have captured all successful node results
                if (statusResponse.status === 'FAILED' && statusResponse.executedNodes) {
                    console.log('Data flow execution failed. Processing executed nodes for results.');
                    // Process any remaining successfully executed nodes to capture their results
                    for (const node of statusResponse.executedNodes) {
                        await processNodeAndChildren(node);
                    }
                }
                
                await klcService.cleanupDataFlowExecution(projectName, projectVersion, dataFlowName, startResponse.jobReference);
                break;
            }

            // Wait before next poll using current interval
            await wait(currentPollInterval);
        }

        // Add error results for any nodes that didn't execute
        for (const node of sortedNodes) {
            if (!processedNodes.has(`${dataFlowName}-${node.id}`)) {
                store.commit('addExecutionResult', { 
                    dataFlowName, 
                    nodeId: node.id, 
                    alias: node.props.alias, 
                    success: false, 
                    error: 'Node did not execute or no results were returned'
                });
                await wait(250);
            }
        }

    } else {
        // Get VueFlow instance ID from the Vuex store state
        const vueFlowId = store.state.vueFlowInstanceId;
        const vfi = useVueFlow(vueFlowId);

        // Retrieve all edges
        const edges = vfi.edges.value;

        // Perform topological sort on nodes and edges
        let sortedNodes;
        if (nodeId) {
            sortedNodes = partialTopologicalSort(nodeId);
        } else {
            sortedNodes = topologicalSort();
        }

        // Helper function to execute a node associated with a given id
        const executeNode = async (n) => {
            const alias = (n.props || {}).alias || n.id;

            // All data validated and available?
            if (!n.props || !n.props.validated) {
                store.commit('addExecutionResult', { dataFlowName, nodeId: n.id, alias, success: false, error: 'Must populate required properties before executing a node'});
                return false;
            }

            // Compile an object of input data from the execution results of input nodes
            // Uses edges (not just input nodes) to access sourceHandle for decision-point branch routing
            const incomingEdges = edges.filter(edge => edge.target === n.id);

            const inputData = incomingEdges.reduce((obj, edge) => {
                const inputNode = sortedNodes.find(node => node.id === edge.source);
                const executionResult = store.getters.getExecutionResults[inputNode.id];

                if (executionResult && executionResult.branchResults) {
                    // Source is a decision-point node — route based on edge's sourceHandle
                    const handleId = edge.sourceHandle;
                    const matchingBranch = Object.values(executionResult.branchResults)
                        .find(br => br.handleId === handleId);

                    if (matchingBranch && matchingBranch.active) {
                        obj[inputNode.id] = {
                            nodeId: executionResult.nodeId,
                            alias: executionResult.alias,
                            data: matchingBranch.data,
                            headers: matchingBranch.headers
                        };
                    } else {
                        obj[inputNode.id] = { skip: true };
                    }
                } else {
                    obj[inputNode.id] = executionResult;
                }
                return obj;
            }, {});

            // Filter out skipped inputs; only skip this node if ALL inputs are skipped
            const validInputs = {};
            let hasValidInput = false;
            for (const [key, val] of Object.entries(inputData)) {
                if (val && !val.skip) {
                    validInputs[key] = val;
                    hasValidInput = true;
                }
            }
            if (!hasValidInput && Object.keys(inputData).length > 0) {
                store.commit('addExecutionSkip', n.id);
                return true;
            }

            // Execute the current node with valid (non-skipped) input data
            const result = await klcService.executeNode(projectType, projectName, projectVersion, dataFlowName, n, validInputs, dataFlowEnvVars, dataFlowSettings, {});

            // If execution is successful, save the result, otherwise alert the user
            store.commit('addExecutionResult', { dataFlowName, nodeId: n.id, alias, ...result });
            
            // Helper to recursively identify and extract child results
            const processChildResults = (result) => {
                // Base case - if no childResults
                if (!result?.data?.childResults) {
                    return;
                }
            
                const childResults = result.data.childResults;
                const flowName = childResults.name;
                const executionResults = childResults.executionResults;
            
                // Process each node's execution results
                for (const nodeId in executionResults) {
                    const currExecutionResult = executionResults[nodeId];
                    
                    // Add current execution result to store
                    store.commit('addExecutionResult', { 
                        dataFlowName: flowName, 
                        nodeId, 
                        ...currExecutionResult 
                    });
            
                    // Recursively process any nested childResults
                    processChildResults(currExecutionResult);
                }
            };
            
            // Invoke helper
            processChildResults(result);
            
            // Update UI to show this node's results immediately
            store.commit('setSelectedExecutionResult', n.id);
            
            // Force Vue to flush reactivity updates to the UI before continuing
            await nextTick();

            return result.success;
        };

        // Clear previous execution results from the store
        store.commit('clearExecutionResults');

        // Loop over the sorted array of nodes and execute each one synchronously
        for (const currentNode of sortedNodes) {
            const execResult = await executeNode(currentNode);

            // Check if successfully executed
            if (!execResult) {
                break;
            }
        }
    }
}

/**
 * Aligns the layout of VueFlow nodes from left to right based on the project type.
 *
 * @param {number} [horizontalSpacing=200] - The horizontal space between nodes.
 * @param {number} [verticalSpacing=200] - The vertical space between nodes.
 * @returns {Promise<void>}
 */
export async function alignNodesLeftToRight(horizontalSpacing = 200, verticalSpacing = 200) {
    // Get the project type from the Vuex store state (converted to lowercase)
    const projectType = store.state.projectType.toLowerCase();

    if (projectType === 'rules') {
        // Remove parent dependencies
        toggleNodeExtent(false);
        
        // Pause in between to allow time for graph to refresh
        await wait(100);

        // Align nodes for rules project type
        alignNodesRules(205, 310);

        // Pause in between to allow time for graph to refresh
        await wait(100);

        // Add back parent dependencies
        toggleNodeExtent(true);

    } else {
        // Align nodes for ETL project type
        alignNodesETL(horizontalSpacing, verticalSpacing);
    }
}

/**
 * Toggles the extent of decision table nodes based on the parent extent.
 *
 * @param {boolean} parentExtent - Indicates whether to set the extent to 'parent' or undefined.
 */
function toggleNodeExtent(parentExtent) {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;

    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);

    // Get the nodes from vfi.nodes.value
    const nodes = vfi.nodes.value;

    // Loop over the nodes array
    for (let node of nodes) {
        // Check if the node type is 'decision-table'
        if (node.type === 'decision-table' && (node.data.props || {}).validated) {
            const parentNode = parentExtent ? node.data.props.processId : undefined;

            // Set the node extent based on the parentExtent value
            const extent = parentExtent ? 'parent' : undefined;

            // Update the node using vfi.updateNode
            vfi.updateNode(node.id, { parentNode, extent });
        }
    }
}

/**
 * Computes the vertical offset of a decision-point handle within the node.
 */
function getDecisionPointHandleOffset(sourceHandle, sourceNode) {
    const branches = sourceNode.data?.props?.branches || [];
    const handleCount = branches.length + 1;
    const NODE_HEIGHT = 125;
    const spacing = NODE_HEIGHT / (handleCount + 1);

    if (sourceHandle === 'branch-default') {
        return spacing * (branches.length + 1);
    }
    const index = parseInt((sourceHandle || '').replace('branch-', ''));
    return isNaN(index) ? 0 : spacing * (index + 1);
}

/**
 * Returns the effective input y-position for a node, accounting for decision-point handle offsets.
 */
function getEffectiveInputY(node, edges, nodeMap, positions) {
    const inputEdges = edges.filter(edge => edge.target === node.id);
    if (inputEdges.length === 0) return Infinity;

    const yValues = inputEdges.map(edge => {
        const pos = positions.get(edge.source);
        if (!pos) return 0;
        const sourceNode = nodeMap.get(edge.source);
        if (sourceNode && sourceNode.type === 'decision-point' && edge.sourceHandle) {
            return pos.y + getDecisionPointHandleOffset(edge.sourceHandle, sourceNode);
        }
        return pos.y;
    });
    return Math.min(...yValues);
}

/**
 * Pure function that calculates node positions for graph layout.
 * Works on plain JavaScript objects (not VueFlow reactive objects).
 *
 * @param {Array} nodes - Array of node objects with id, type, and data properties
 * @param {Array} edges - Array of edge objects with source and target properties
 * @param {string} projectType - Project type ('rules' or 'etl')
 * @param {number} [horizontalSpacing=200] - Horizontal spacing between levels
 * @param {number} [verticalSpacing=200] - Vertical spacing between nodes
 * @returns {Map<string, {x: number, y: number}>} - Map of nodeId to position {x, y}
 */
function calculateNodePositions(nodes, edges, projectType, horizontalSpacing = 200, verticalSpacing = 200) {
    // Create node map for quick lookup
    const nodeMap = new Map(nodes.map(node => [node.id, node]));
    
    // Build adjacency list
    const adjacencyList = new Map();
    for (let node of nodes) {
        adjacencyList.set(node.id, []);
    }
    for (let edge of edges) {
        const { source, target } = edge;
        adjacencyList.get(source).push(target);
    }

    // Determine the level (depth) of each node in the graph
    const levels = new Map();
    const determineLevel = (nodeId, currentLevel = 0) => {
        if (!levels.has(nodeId) || levels.get(nodeId) < currentLevel) {
            levels.set(nodeId, currentLevel);
        }
        for (let nextNodeId of adjacencyList.get(nodeId)) {
            determineLevel(nextNodeId, currentLevel + 1);
        }
    };

    // Find root nodes (nodes with no incoming edges)
    const rootNodes = nodes.filter(node => !edges.some(edge => edge.target === node.id));
    for (let node of rootNodes) {
        determineLevel(node.id);
    }

    // Group nodes by level
    const nodesByLevel = new Map();
    for (let [nodeId, level] of levels) {
        if (!nodesByLevel.has(level)) {
            nodesByLevel.set(level, []);
        }
        nodesByLevel.get(level).push(nodeMap.get(nodeId));
    }

    // Calculate positions based on project type
    const positions = new Map();

    if (projectType.toLowerCase() === 'rules') {
        // Rules layout: Handle process nodes separately
        for (let [level, nodesAtLevel] of nodesByLevel) {
            const nodePositions = new Map();
            let nodeNum = 0;

            for (let node of nodesAtLevel) {
                // Skip process nodes in first pass
                if (node.type === 'process') {
                    continue;
                }

                const inputNodes = edges
                    .filter(edge => edge.target === node.id)
                    .map(edge => nodeMap.get(edge.source));
                const inputPositions = inputNodes.map(inputNode => {
                    const pos = positions.get(inputNode.id);
                    return pos ? pos.y : 0;
                });

                let yPosition;
                if (inputPositions.length > 0) {
                    yPosition = Math.min(...inputPositions);
                } else {
                    yPosition = nodeNum * verticalSpacing;
                }

                // Avoid position collisions
                while (nodePositions.has(yPosition)) {
                    yPosition += verticalSpacing;
                }

                positions.set(node.id, {
                    x: level * horizontalSpacing,
                    y: yPosition
                });

                nodePositions.set(yPosition, node.id);
                nodeNum++;
            }
        }

        // Second pass: Position process nodes based on their children
        for (let node of nodes) {
            if (node.type === 'process') {
                const childNodes = nodes.filter(childNode => 
                    childNode.data?.props?.processId === node.id
                );
                if (childNodes.length > 0) {
                    const childPositions = childNodes
                        .map(childNode => positions.get(childNode.id))
                        .filter(pos => pos !== undefined);
                    
                    if (childPositions.length > 0) {
                        const minX = Math.min(...childPositions.map(pos => pos.x));
                        const minY = Math.min(...childPositions.map(pos => pos.y));
                        positions.set(node.id, {
                            x: minX - (65 / 2),
                            y: minY - 100
                        });
                    }
                }
            }
        }
    } else {
        // ETL layout: Simpler positioning
        for (let [level, nodesAtLevel] of nodesByLevel) {
            const nodePositions = new Map();
            let nodeNum = 0;

            // Sort nodes by their effective input y-position so decision-point
            // branch ordering is preserved (top handle above bottom handle)
            nodesAtLevel.sort((a, b) => {
                const aY = getEffectiveInputY(a, edges, nodeMap, positions);
                const bY = getEffectiveInputY(b, edges, nodeMap, positions);
                return aY - bY;
            });

            for (let node of nodesAtLevel) {
                const inputEdges = edges.filter(edge => edge.target === node.id);
                const inputPositions = inputEdges.map(edge => {
                    const pos = positions.get(edge.source);
                    if (!pos) return 0;
                    const sourceNode = nodeMap.get(edge.source);
                    if (sourceNode && sourceNode.type === 'decision-point' && edge.sourceHandle) {
                        return pos.y + getDecisionPointHandleOffset(edge.sourceHandle, sourceNode);
                    }
                    return pos.y;
                });

                let yPosition;
                if (inputPositions.length > 0) {
                    yPosition = Math.min(...inputPositions);
                } else {
                    yPosition = nodeNum * verticalSpacing;
                }

                // Avoid position collisions
                while (nodePositions.has(yPosition)) {
                    yPosition += verticalSpacing;
                }

                positions.set(node.id, {
                    x: level * horizontalSpacing,
                    y: yPosition
                });

                nodePositions.set(yPosition, node.id);
                nodeNum++;
            }
        }
    }

    return positions;
}

/**
 * Aligns the layout of VueFlow nodes from left to right, with inputs on the left and outputs on the right.
 *
 * @param {number} [horizontalSpacing=200] - The horizontal space between nodes.
 * @param {number} [verticalSpacing=200] - The vertical space between nodes.
 * @returns {void}
 */
export function alignNodesRules(horizontalSpacing = 200, verticalSpacing = 200) {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;

    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);

    // Retrieve all nodes and edges
    const nodes = vfi.nodes.value;
    const edges = vfi.edges.value;

    // Calculate positions using the helper function
    const positions = calculateNodePositions(nodes, edges, 'rules', horizontalSpacing, verticalSpacing);

    // Apply calculated positions to VueFlow nodes
    for (let node of nodes) {
        const newPosition = positions.get(node.id);
        if (newPosition) {
            vfi.updateNode(node.id, { position: newPosition });
        }
    }

    // Center the flow in the viewport after repositioning
    setTimeout(() => vfi.fitView({ padding: 0.15 }), 50);
}

/**
 * Aligns the layout of VueFlow nodes from left to right, with inputs on the left and outputs on the right.
 *
 * @param {number} [horizontalSpacing=200] - The horizontal space between nodes.
 * @param {number} [verticalSpacing=200] - The vertical space between nodes.
 * @returns {void}
 */
export function alignNodesETL(horizontalSpacing = 200, verticalSpacing = 200) {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;

    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);

    // Retrieve all nodes and edges
    const nodes = vfi.nodes.value;
    const edges = vfi.edges.value;

    // Calculate positions using the helper function
    const positions = calculateNodePositions(nodes, edges, 'etl', horizontalSpacing, verticalSpacing);

    // Apply calculated positions to VueFlow nodes
    for (let node of nodes) {
        const newPosition = positions.get(node.id);
        if (newPosition) {
            vfi.updateNode(node.id, { position: newPosition });
        }
    }

    // Center the flow in the viewport after repositioning
    setTimeout(() => vfi.fitView({ padding: 0.15 }), 50);
}

export function compareDataFlows() {
    const { dataFlowNodes, vueFlowInstanceId } = store.state;

    // Get the VueFlow instance associated with the current ID
    const vfi = useVueFlow(vueFlowInstanceId);

    const prevDataFlow = JSON.parse(dataFlowNodes);
    const currDataFlow = vfi.toObject();
    
    return deepCompare(prevDataFlow, currDataFlow);
}
function deepCompare(prevDataFlow, currDataFlow) {
    if (prevDataFlow === currDataFlow) {
        return true;
    }
    if (typeof prevDataFlow !== 'object' || typeof currDataFlow !== 'object' || prevDataFlow == null || currDataFlow == null) {
        return false;
    }
    let keys1 = Object.keys(prevDataFlow);
    let keys2 = Object.keys(currDataFlow);
    if (keys1.length !== keys2.length) {
        return false;
    }
    for (let key of keys1) {
        if (!keys2.includes(key)) {
            return false;
        }
        if (!deepCompare(prevDataFlow[key], currDataFlow[key])) {
            return false;
        }
    }
    return true;
}
/**
 * Filters the Vue Flow nodes where type = process and returns an object array
 * with { title: node.props.alias || node.id, value: node.id }.
 *
 * @returns {Array} - An array of objects representing the filtered process nodes.
 */
export function getProcessNodes() {
    // Get the VueFlow instance associated with the current ID
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = useVueFlow(vueFlowId);
  
    // Get nodes for the current flow
    const nodes = vfi.nodes.value;
  
    // Filter the nodes where type is 'process'
    const processNodes = nodes.filter(node => node.type === 'process');
  
    // Map the filtered nodes to an object array with title and value properties
    const result = processNodes.map(node => ({
        title: node.data?.props?.alias || node.id, // Use node.props.alias if available, otherwise use node.id
        value: node.id
    }));
  
    return result;
}

/**
 * Updates the parentNode property of a node in the Vue Flow instance.
 *
 * @param {string} nodeId - The ID of the node to update.
 * @param {string} parentNodeId - The ID of the parent node to set.
 */
export function updateNodeParent(nodeId, parentNodeId) {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;
  
    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);
  
    // Update the parentNode property of the specified node
    vfi.updateNode(nodeId, { parentNode: parentNodeId, extent: 'parent' });

    // Update the width of the parent node
    const newParentWidth = Math.max(200, getChildNodeCount(parentNodeId) * 200);
    vfi.updateNodeData(parentNodeId, { width: newParentWidth });
}

/**
 * Retrieves the first child node with the specified parent node ID.
 *
 * @param {string} parentNodeId - The ID of the parent node.
 * @returns {Object|null} The first child node object or null if no child node is found.
 */
export function getFirstChildNode(parentNodeId) {  
    // Get a sorted list of nodes using the topologicalSort helper function
    const sortedNodes = topologicalSort();
  
    // Find the first node where node.props.processId matches the parentNodeId
    const childNode = sortedNodes.find(node => node.props.processId === parentNodeId);

    // Set input nodes
    if (childNode) {
        childNode.inputNodes = getConnectedInputs(childNode.id) || [];
    }
  
    // Return the child node object
    return childNode;
}

/**
 * Retrieves the number of child nodes for the specified parent node ID.
 *
 * @param {string} parentNodeId - The ID of the parent node.
 * @returns {number} The number of child nodes.
 */
export function getChildNodeCount(parentNodeId) {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;
  
    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);
  
    // Filter the nodes to get only the child nodes where node.props.processId matches the parentNodeId
    const childNodes = vfi.nodes.value.filter(node => (node.data.props || {}).processId === parentNodeId);
  
    // Return the number of child nodes
    return childNodes.length;
}

/**
 * Retrieves the data model attributes from the current VueFlow instance.
 *
 * @returns {Object[]} An array of objects representing the data model attributes.
 */
export function getDataModelAttributes() {
    // Get the VueFlow instance ID from the Vuex store state
    const vueFlowId = store.state.vueFlowInstanceId;
    // Get the VueFlow instance associated with the given ID
    const vfi = useVueFlow(vueFlowId);
    // Get the execution results from the Vuex store state
    const executionResults = store.getters.getExecutionResults || {};

    // Filter the nodes to get only the input-file, input-database, and decision-table nodes
    const relevantNodes = vfi.nodes.value.filter(node =>
        ['input-file', 'input-database', 'decision-table'].includes(node.type)
    );

    // Initialize an array to store the data model attributes
    const dataModelAttributes = [];
    // Create a set to track unique attributes
    const uniqueAttributes = new Set();

    // Iterate over the relevant nodes
    for (const node of relevantNodes) {
        let attributes = [];

        if (node.type === 'input-file' || node.type === 'input-database') {
            // Get the data model attributes for input-file and input-database nodes
            attributes = getInputNodeAttributes(node, executionResults);
        } else if (node.type === 'decision-table') {
            // Get the data model attributes for decision-table nodes
            attributes = getDecisionTableAttributes(node, executionResults);
        }

        // Add unique attributes to the data model attributes array
        for (const attr of attributes) {
            const uniqueKey = `${attr.entity}.${attr.attribute}`;
            if (!uniqueAttributes.has(uniqueKey)) {
                uniqueAttributes.add(uniqueKey);
                dataModelAttributes.push(attr);
            }
        }
    }

    return dataModelAttributes;
}

/**
 * Retrieves the data model attributes for decision table nodes.
 *
 * @param {Object} node - The decision table node.
 * @param {Object} executionResults - The execution results object.
 * @returns {Object[]} An array of objects representing the data model attributes for decision table nodes.
 */
function getDecisionTableAttributes(node, executionResults) {
    // Get the column headers and data from the execution results for the given node
    const data = (executionResults[node.id] || {}).data || [];

    // Get the decision table actions from the node's properties
    const decisionTableActions = (node.data?.props?.decisionTable || {}).actions || [];

    // Filter actions with new attributes and map them to data model attributes
    return decisionTableActions
        .filter(action => action.newAttribute)
        .map(action => {
            const { entity, attribute } = action;

            // Find the longest non-blank/non-null sample value from the execution results for the given node and attribute
            const sampleValue = getLongestNonBlankValue(data, entity, attribute);

            // Infer the data type, length, and precision based on the sample value
            const { dataType, dataLength, dataPrecision } = inferDataType(sampleValue);

            return {
                entity,
                attribute,
                dataType,
                dataLength,
                dataPrecision
            };
        });
}

/**
 * Retrieves the data model attributes for input nodes (input-file and input-database).
 *
 * @param {Object} node - The input node.
 * @param {Object} executionResults - The execution results object.
 * @returns {Object[]} An array of objects representing the data model attributes for input nodes.
 */
function getInputNodeAttributes(node, executionResults) {
    // Get the column headers and data from the execution results for the given node
    const columns = (executionResults[node.id] || {}).headers || [];
    const data = (executionResults[node.id] || {}).data || [];

    // Map each column to a data model attribute
    return columns.map(column => {
        // Remove square brackets from the column name
        const cleanedColumn = column.replace(/[\[\]]/g, '');
        // Split the column name by dot to get entity and attribute
        const parts = cleanedColumn.split('.');

        let entity, attribute;
        if (parts.length === 2) {
            [entity, attribute] = parts;
        } else {
            entity = node.data?.props?.alias;
            attribute = cleanedColumn;
        }

        // Find the longest non-blank/non-null sample value from the data
        const sampleValue = getLongestNonBlankValue(data, entity, attribute);

        // Infer the data type, length, and precision based on the sample value
        const { dataType, dataLength, dataPrecision } = inferDataType(sampleValue);

        return {
            entity,
            attribute,
            dataType,
            dataLength,
            dataPrecision
        };
    });
}

/**
 * Finds the longest non-blank/non-null value from an array of objects for a given entity and attribute.
 *
 * @param {Object[]} data - The array of objects to search.
 * @param {string} entity - The entity name.
 * @param {string} attribute - The attribute name.
 * @returns {string|null} The longest non-blank/non-null value, or null if not found.
 */
function getLongestNonBlankValue(data, entity, attribute) {
    const keys = [
        `[${entity}.${attribute}]`,
        `${entity}.${attribute}`,
        attribute
    ];

    let longestValue = null;
    let maxLength = 0;

    for (const row of data) {
        for (const key of keys) {
            if (Object.prototype.hasOwnProperty.call(row, key)) {
                const value = row[key];
                if (value !== null && value !== undefined && value.toString().trim() !== '') {
                    const length = value.toString().length;
                    if (length > maxLength) {
                        longestValue = value;
                        maxLength = length;
                    }
                }
                break;
            }
        }
    }

    return longestValue;
}

/**
 * Infers the data type, length, and precision based on a given value.
 *
 * @param {*} value - The value to infer the data type from.
 * @returns {Object} An object containing the inferred data type, length, and precision.
 */
function inferDataType(value) {
    if (value === null || value === undefined) {
        return {
            dataType: 'string',
            dataLength: 0,
            dataPrecision: 0
        };
    }

    // Clean the value by converting to string, trimming, and removing commas
    const cleanedValue = value.toString().trim().replace(/,/g, '');

    if (!isNaN(cleanedValue)) {
        const decimalParts = cleanedValue.split('.');
        if (decimalParts.length === 2) {
            return {
                dataType: 'numeric',
                dataLength: 0,
                dataPrecision: decimalParts[1].length
            };
        } else {
            return {
                dataType: 'numeric',
                dataLength: 0,
                dataPrecision: 0
            };
        }
    } else if (cleanedValue.toLowerCase() === 'true' || cleanedValue.toLowerCase() === 'false') {
        return {
            dataType: 'boolean',
            dataLength: 0,
            dataPrecision: 0
        };
    } else if (!isNaN(Date.parse(cleanedValue))) {
        return {
            dataType: 'date',
            dataLength: 0,
            dataPrecision: 0
        };
    } else {
        return {
            dataType: 'string',
            dataLength: cleanedValue.length,
            dataPrecision: 0
        };
    }
}

/**
 * Initializes the sourceName property for nodes that use it based on connected inputs.
 * This mimics the initializeData() logic from Vue components.
 * 
 * @param {string} nodeId - The ID of the node to initialize
 * @returns {boolean} - True if sourceName was set, false otherwise
 */
export function initializeNodeData(nodeId) {
    // Get the VueFlow instance
    const vueFlowId = store.state.vueFlowInstanceId;
    const vfi = useVueFlow(vueFlowId);
    
    // Find the node
    const node = vfi.findNode(nodeId);
    if (!node) {
        return false;
    }
    
    // Check if this node type uses sourceName property
    const nodeTypesWithSourceName = [
        'output-database', 'output-file', 'transform', 'filter', 'decision-table', 'replicate'
    ];
    
    if (!nodeTypesWithSourceName.includes(node.type)) {
        return false; // Node type doesn't use sourceName
    }
    
    // Get connected inputs using existing function
    const connectedInputs = getConnectedInputs(nodeId);
    
    // Initialize sourceName based on connected inputs (same logic as Vue components)
    if (connectedInputs.length > 0) {
        // Set sourceName to the first connected input's value
        const sourceName = connectedInputs[0].value;
        
        // Update node data with sourceName
        const nodeData = {
            props: {
                ...node.data.props,
                sourceName: sourceName
            }
        };
        
        updateNodeData(nodeId, nodeData);
        return true;
    } else {
        // No connected inputs, set sourceName to null
        const nodeData = {
            props: {
                ...node.data.props,
                sourceName: null
            }
        };
        
        updateNodeData(nodeId, nodeData);
        return false;
    }
}

/**
 * Waits for a specified time.
 *
 * @param {number} ms - The time to wait in milliseconds.
 * @returns {Promise<void>}
 */
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
