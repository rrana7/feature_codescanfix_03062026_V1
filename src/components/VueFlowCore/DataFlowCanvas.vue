<template>
<v-layout>
    <Sidebar v-if="!locked" />
    <v-main>
        <div id="data-flow-canvas" @drop="onDrop">
            <VueFlow
                @dragover="onDragOver"
                @dragleave="onDragLeave"
                :edge-types="edgeTypes"
                :default-viewport="{ zoom: 1 }"
                :min-zoom="0.1"
                :max-zoom="2"
                :nodes-draggable="!isInitialLoad"
                :nodes-connectable="!isInitialLoad"
                :elements-selectable="!isInitialLoad"
                :pan-on-drag="!isInitialLoad"
                :delete-key-code="null"
            >
                <template #node-input-file="props">
                    <DataFlowInputFileNode :id="props.id" :data="props.data" />
                </template>
                <template #node-output-file="props">
                    <DataFlowOutputFileNode :id="props.id" :data="props.data" />
                </template>
                <template #node-input-database="props">
                    <DataFlowInputDatabaseNode :id="props.id" :data="props.data" />
                </template>
                <template #node-output-database="props">
                    <DataFlowOutputDatabaseNode :id="props.id" :data="props.data" />
                </template>
                <template #node-data-transform="props">
                    <DataFlowTransformNode :id="props.id" :data="props.data" />
                </template>
                <template #node-data-merge="props">
                    <DataFlowMergeNode :id="props.id" :data="props.data" />
                </template>
                <template #node-sql-query="props">
                    <DataFlowSQLQueryNode :id="props.id" :data="props.data" />
                </template>
                <template #node-invoke-service="props">
                    <DataFlowInvokeServiceNode :id="props.id" :data="props.data" />
                </template>
                <template #node-decision-table="props">
                    <DataFlowDecisionTableNode :id="props.id" :data="props.data" />
                </template>
                <template #node-data-filter="props">
                    <DataFlowFilterNode :id="props.id" :data="props.data" />
                </template>
                <template #node-process="props">
                    <DataFlowProcessNode :id="props.id" :data="props.data" />
                </template>
                <template #node-pre-condition="props">
                    <DataFlowPreConditionNode :id="props.id" :data="props.data" />
                </template>
                <template #node-data-purge="props">
                    <DataFlowPurgeNode :id="props.id" :data="props.data" />
                </template>
                <template #node-replicate-file="props">
                    <DataFlowReplicateNode :id="props.id" :data="props.data" />
                </template>
                <template #node-sql-union="props">
                    <DataFlowSQLUnionNode :id="props.id" :data="props.data" />
                </template>
                <template #node-agent="props">
                    <DataFlowAgentNode :id="props.id" :data="props.data" />
                </template>
                <template #node-decision-point="props">
                    <DataFlowDecisionPointNode :id="props.id" :data="props.data" />
                </template>
                <template #edge-custom="buttonEdgeProps">
                    <CustomEdge
                        :id="buttonEdgeProps.id"
                        :source-x="buttonEdgeProps.sourceX"
                        :source-y="buttonEdgeProps.sourceY"
                        :target-x="buttonEdgeProps.targetX"
                        :target-y="buttonEdgeProps.targetY"
                        :source-position="buttonEdgeProps.sourcePosition"
                        :target-position="buttonEdgeProps.targetPosition"
                        :marker-end="buttonEdgeProps.markerEnd"
                        :style="buttonEdgeProps.style"
                        :data="buttonEdgeProps.data"
                    />
                </template>
                <Background :pattern-color="dotColor" :gap="24" />
                <Controls position="top-left">
                    <ControlButton title="Align Node Positions" @click="alignNodesLeftToRight()">
                        <v-icon>mdi-swap-horizontal</v-icon>
                    </ControlButton>
                    <ControlButton title="Toggle Minimap" @click="toggleMinimap">
                        <v-icon>{{ minimapVisible ? 'mdi-map-minus' : 'mdi-map' }}</v-icon>
                    </ControlButton>
                </Controls>
                <MiniMap 
                  v-if="minimapVisible" 
                  pannable 
                  position="bottom-left" 
                  aria-label="Minimap" 
                  title="Minimap" 
                />
            </VueFlow>
        </div>
    </v-main>
</v-layout>
</template>

<script setup>
import { reactive, computed, ref, watch, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useTheme } from 'vuetify';
import { VueFlow, useVueFlow } from '@vue-flow/core';
import { Controls, ControlButton } from '@vue-flow/controls';
import { MiniMap } from '@vue-flow/minimap';
import { Background } from '@vue-flow/background';
import useDragAndDrop from '@/js/useDnD';
import { isValidConnection, getConnectedInputs, alignNodesLeftToRight, clearAllCachedPDFs } from '@/js/dataFlowFunctions';
import { mergeObjects } from '@/js/dataValidationFunctions';

// Import custom Vue components for sidebar and nodes
import Sidebar from '@/components/VueFlowCore/DataFlowSidebar';
import DataFlowInputFileNode from '@/components/VueFlowNodes/DataFlowInputFileNode';
import DataFlowOutputFileNode from '@/components/VueFlowNodes/DataFlowOutputFileNode';
import DataFlowInputDatabaseNode from '@/components/VueFlowNodes/DataFlowInputDatabaseNode';
import DataFlowOutputDatabaseNode from '@/components/VueFlowNodes/DataFlowOutputDatabaseNode';
import DataFlowTransformNode from '@/components/VueFlowNodes/DataFlowTransformNode';
import DataFlowMergeNode from '@/components/VueFlowNodes/DataFlowMergeNode';
import DataFlowSQLQueryNode from '@/components/VueFlowNodes/DataFlowSQLQueryNode';
import DataFlowInvokeServiceNode from '@/components/VueFlowNodes/DataFlowInvokeServiceNode';
import DataFlowDecisionTableNode from '@/components/VueFlowNodes/DataFlowDecisionTableNode';
import DataFlowFilterNode from '@/components/VueFlowNodes/DataFlowFilterNode';
import DataFlowProcessNode from '@/components/VueFlowNodes/DataFlowProcessNode';
import DataFlowPreConditionNode from '@/components/VueFlowNodes/DataFlowPreConditionNode';
import DataFlowPurgeNode from '@/components/VueFlowNodes/DataFlowPurgeNode'
import DataFlowReplicateNode from '@/components/VueFlowNodes/DataFlowReplicateNode';
import DataFlowSQLUnionNode from '@/components/VueFlowNodes/DataFlowSQLUnionNode';
import DataFlowAgentNode from '@/components/VueFlowNodes/DataFlowAgentNode';
import DataFlowDecisionPointNode from '@/components/VueFlowNodes/DataFlowDecisionPointNode';
import CustomEdge from './CustomEdge.vue';

// Import config file with node prop info
import nodeProps from '@/data/dataFlowNodeProperties.json';

// Import Vuex store
const store = useStore();
const theme = useTheme();

// Computed property for dot color based on theme
const dotColor = computed(() => {
    return theme.current.value.colors['accent4'];
});

// Import Vue Flow event handlers and functions
const { onInit, onConnect, addEdges, onNodeClick, onNodesChange, onEdgesChange, onEdgeClick, getSelectedNodes, getSelectedEdges, getNodes, getEdges, toObject, removeEdges, findNode, updateNodeInternals } = useVueFlow();

// Import drag and drop event handlers
const { onDragOver, onDrop, onDragLeave } = useDragAndDrop();

// Define custom edge types
const edgeTypes = reactive({
  custom: CustomEdge,
});

const locked = computed(() => { return store.state.dataflowLockedBy && store.state.dataflowLockedBy !== '' ? true : false });

const minimapVisible = ref(true); 

// Track if initial load is complete to avoid triggering unsaved changes
const isInitialLoad = ref(true);

// Debounce timer for auto-saving drafts
let draftSaveTimer = null;

/**
 * Handles keyboard events for edge deletion (Delete and Backspace).
 * Vue Flow's built-in delete handling is disabled via :delete-key-code="null"
 * because it calls removeNodes on selected nodes, which cascades to remove
 * all edges connected to those nodes — not just the intended edge.
 */
function handleKeyDown(event) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
        // Get selected edges
        const selectedEdges = getSelectedEdges.value;

        // If there are selected edges, delete them
        if (selectedEdges && selectedEdges.length > 0) {
            event.preventDefault(); // Prevent default browser behavior
            const edgeIds = selectedEdges.map(edge => edge.id);
            removeEdges(edgeIds);
        }
    }
}

/**
 * Saves the current flow state as a draft with debouncing
 */
function saveDraftWithDebounce() {
    const { projectName, projectVersion, dataFlowName } = store.state;
    
    // Only save if we have a valid dataflow loaded
    if (!projectName || !projectVersion || !dataFlowName) {
        return;
    }

    // Clear existing timer
    if (draftSaveTimer) {
        clearTimeout(draftSaveTimer);
    }

    // Set new timer to save after 1 second of inactivity
    draftSaveTimer = setTimeout(() => {
        // Get current flow data from the Vue Flow instance
        const flowData = toObject();
        
        // Save the flow data (including empty state when all nodes are deleted)
        if (!flowData) {
            console.warn('Skipping draft save: no flow data available');
            return;
        }
        
        store.commit('saveDraftDataFlow', {
            projectName,
            projectVersion,
            dataFlowName,
            flowData
        });
    }, 1000);
}

/**
 * Toggles the visibility of the minimap component in the data flow canvas.
 * When called, this method inverts the current state of the minimap visibility,
 * showing or hiding the minimap accordingly.
 *
 * @returns {void}
 */
function toggleMinimap() {
  minimapVisible.value = !minimapVisible.value;
}

// Called when the VueFlow viewport is initialized
onInit((vueFlowInstance) => {
    // Fit to canvas size by default
    vueFlowInstance.fitView()

    // Save instance in Vue store
    store.commit('setVueFlowInstanceId', vueFlowInstance.id);
    
    // Allow auto-save after initialization completes
    setTimeout(() => {
        isInitialLoad.value = false;
    }, 1000);
});

// Called when a new connection is created
onConnect((connection) => {
    if (isValidConnection(connection)) {
        connection['markerEnd'] = { type: 'arrowclosed', width: 20, height: 20 };
        connection['type'] = 'custom';
        connection['sourcePosition'] = 'right';
        connection['targetPosition'] = 'left';

        // Set branch label for edges originating from decision-point nodes
        const sourceNode = findNode(connection.source);
        if (sourceNode && sourceNode.type === 'decision-point') {
            const branches = sourceNode.data?.props?.branches || [];
            const handleId = connection.sourceHandle;
            let branchLabel;
            if (handleId === 'branch-default') {
                branchLabel = 'Default';
            } else {
                const branchIndex = parseInt((handleId || '').replace('branch-', ''));
                const branch = branches[branchIndex];
                branchLabel = branch?.label || '';
            }
            connection['data'] = { branchLabel };
        }

        addEdges(connection);
        store.commit('clearSelectedNode');

        // Clear cached PDFs as flow structure changed
        clearAllCachedPDFs();

        // Recalculate edge positions for decision-point nodes
        if (sourceNode && sourceNode.type === 'decision-point') {
            setTimeout(() => updateNodeInternals(connection.source));
        }
        const targetNode = findNode(connection.target);
        if (targetNode && targetNode.type === 'decision-point') {
            setTimeout(() => updateNodeInternals(connection.target));
        }
    }
});

// When node is clicked, update the Vuex store
onNodeClick(({ _, node }) => {
    const selectedNodes = getSelectedNodes.value;
    
    if (selectedNodes.length > 1) {
        store.commit('clearSelectedNode');
        store.commit('setSelectedNodeIds', selectedNodes);

    } else {
        // Get node properties from config and hydrate
        const propSchema = JSON.parse(JSON.stringify(nodeProps[node.type].properties));
        const propValues = node.data.props || {};
        node.data.props = mergeObjects(propValues, propSchema);

        // Get connected inputs and add to store
        node.data.inputNodes = getConnectedInputs(node.id);

        // Add selected node to store
        store.commit('setSelectedNode', node);
        store.commit('setSelectedNodeIds', selectedNodes);
    }
});

// Clear selected node if selected node is deleted
onNodesChange((nodeChanges) => {
    for (const nc of nodeChanges) {
        if (nc.type === 'remove') {
            store.commit('clearSelectedNode', nc.id);
        }
    }
    
    // Skip auto-save during initial load to avoid false "unsaved changes"
    if (isInitialLoad.value) {
        return;
    }
    
    // Only save draft for meaningful changes (add, remove, position, update)
    // Skip 'select' and 'dimensions' changes as they come from node clicks/UI interactions
    const hasMeaningfulChanges = nodeChanges.some(change => 
        change.type === 'add' || 
        change.type === 'remove' || 
        change.type === 'position' ||
        change.type === 'update' ||
        change.type === 'replace'
        );
    
    if (hasMeaningfulChanges) {
        saveDraftWithDebounce();
    }

    // Clear cached PDFs if nodes were structurally changed (not position/selection)
    const hasStructuralChanges = nodeChanges.some(change =>
        change.type === 'add' ||
        change.type === 'remove' ||
        change.type === 'update' ||
        change.type === 'replace'
    );
    if (hasStructuralChanges) {
        clearAllCachedPDFs();
    }
});

// Save draft when edges change
onEdgesChange((edgeChanges) => {
    // Skip auto-save during initial load to avoid false "unsaved changes"
    if (isInitialLoad.value) {
        return;
    }

    if (edgeChanges && edgeChanges.length > 0) {
        // Clear cached PDFs if edges were added or removed
        const hasStructuralChanges = edgeChanges.some(change =>
            change.type === 'add' || change.type === 'remove'
        );
        if (hasStructuralChanges) {
            clearAllCachedPDFs();
        }

        saveDraftWithDebounce();
    }
});

// Clear selected node if edge is selected instead
onEdgeClick(() => {
    // Unselect all nodes
    const selectedNodes = getSelectedNodes.value;
    selectedNodes.forEach((node) => { node.selected = false; });
    
    // Clear selected nodes from store
    store.commit('clearSelectedNode');
});

// Watch for dataflow changes to reset initial load flag
watch(() => store.state.dataFlowName, (newName, oldName) => {
    // Only reset if the name actually changed (not just a re-render)
    if (newName !== oldName) {
        resetInitialLoadState();
    }
});

// Watch for dataflow reloads (when same dataflow is loaded from backend)
watch(() => store.state.dataFlowUpdatedAt, (newTime, oldTime) => {
    // Reset when updatedAt changes (indicates a fresh load from backend)
    if (newTime !== oldTime && newTime) {
        resetInitialLoadState();
    }
});

// Watch for manual canvas reset trigger (e.g., when discarding changes)
watch(() => store.state.canvasResetTrigger, () => {
    resetInitialLoadState();
});

/**
 * Resets the initial load state to prevent auto-save during dataflow initialization
 */
function resetInitialLoadState() {
    // Reset initial load flag when loading/switching dataflows
    isInitialLoad.value = true;
    
    // Clear any pending draft saves
    if (draftSaveTimer) {
        clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
    }
    
    // Allow auto-save after a short delay for the dataflow to initialize
    setTimeout(() => {
        isInitialLoad.value = false;
    }, 1000);
}

// Add document-level keyboard event listener for Delete key
onMounted(() => {
    document.addEventListener('keydown', handleKeyDown);
});

// Clean up event listener
onUnmounted(() => {
    document.removeEventListener('keydown', handleKeyDown);
});


</script>

<style lang="scss" scoped>
// Import the necessary styles for Vue Flow to work
@import '@vue-flow/core/dist/style.css';

// Import the default theme
@import '@vue-flow/core/dist/theme-default.css';

// Import default controls styles
@import '@vue-flow/controls/dist/style.css';

// Import default minimap styles
@import '@vue-flow/minimap/dist/style.css';

// Import default resizer styles
@import '@vue-flow/node-resizer/dist/style.css';

// Set custom styles of process modeler
#data-flow-canvas {
    width: 100%;
    height: 625px;
    overflow-y: hidden;

    // Make minimap a bit smaller
    .vue-flow__minimap {
        transform: scale(75%);
        transform-origin: bottom left;
    }

    // Transpose layout of control bar
    .vue-flow__controls {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        color: #222;
    }
}
</style>

<style lang="scss">
#data-flow-canvas {
    .vue-flow__handle {
        height: 10px;
        width: 10px;
    }
    .vue-flow__handle-valid {
        background:green;
    }
    .vue-flow__edges {
        z-index: 9999 !important;

        path {
            stroke-width: 2;
        }
    }
}
</style>