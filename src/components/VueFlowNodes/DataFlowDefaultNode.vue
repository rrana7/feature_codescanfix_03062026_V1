<template>
<div>
    <div>
        <v-tooltip :text="nodeTooltip">
            <template v-slot:activator="{ props }">
                <v-card :class="nodeClass" v-bind="props">
                    <v-card-text class="d-flex flex-column justify-center align-center fill-height">
                        <v-icon :icon="icon"></v-icon>
                    </v-card-text>
                </v-card>
            </template>
        </v-tooltip>
        <v-tooltip :text="nodeLabel">
            <template v-slot:activator="{ props }">
                <v-card class="text-centered ma-2 opacity-75" variant="text" v-bind="props">
                    <v-card-text class="pa-2 ma-0">
                        <p class="text-md-center node-label">{{ nodeLabel }}</p>
                    </v-card-text>
                </v-card>
            </template>
        </v-tooltip>
    </div>
    <NodeToolbar :is-visible="showToolbar" :position="data.toolbarPosition">
        <v-card class="pa-2 opacity-50" variant="flat">
            <v-tooltip text="Run Node">
                <template v-slot:activator="{ props }">
                    <v-icon class="px-4" v-bind="props" @click="runNode">mdi-play-circle-outline</v-icon>
                </template>
            </v-tooltip>
            <v-tooltip v-if="toolbarItems.download" :text="downloadTooltipText">
                <template v-slot:activator="{ props }">
                    <v-icon class="px-4" v-bind="props" @click="downloadFile()">mdi-download-circle-outline</v-icon>
                </template>
            </v-tooltip>
            <v-tooltip v-if="toolbarItems.cache && !hasCachedPDF" :text="cacheTooltipText">
                <template v-slot:activator="{ props }">
                    <v-icon class="px-4" v-bind="props" @click="cachePDF()">mdi-thumb-up-outline</v-icon>
                </template>
            </v-tooltip>
            <v-tooltip v-if="toolbarItems.clearCache && hasCachedPDF" :text="clearCacheTooltipText">
                <template v-slot:activator="{ props }">
                    <v-icon class="px-4" v-bind="props" @click="clearCachedPDF()">mdi-delete-clock-outline</v-icon>
                </template>
            </v-tooltip>
            <v-tooltip text="Duplicate Node">
                <template v-slot:activator="{ props }">
                    <v-icon class="px-4" v-bind="props" @click="duplicateNode(id)">mdi-content-duplicate</v-icon>
                </template>
            </v-tooltip>
            <v-tooltip text="Delete Node">
                <template v-slot:activator="{ props }">
                    <v-icon class="px-4" v-bind="props" @click="deleteNode(id)">mdi-trash-can-outline</v-icon>
                </template>
            </v-tooltip>
        </v-card>
    </NodeToolbar>
</div>
</template>

<script setup>
import { computed } from 'vue';
import { NodeToolbar } from '@vue-flow/node-toolbar';
import { useStore } from 'vuex';
import { useTheme } from 'vuetify';
import { executeDataFlow, duplicateNode, deleteNode, updateNodeData } from '@/js/dataFlowFunctions';
import klcService from '@/klcService';

const store = useStore();
const theme = useTheme();

const props = defineProps({
    id: {
        type: String,
        required: true,
    },
    data: {
        type: Object,
        required: true,
    },
    name: {
        type: String,
        required: true
    },
    type: {
        type: String,
        required: true
    },
    icon: {
        type: String,
        required: true
    },
    toolbarItems: {
        type: Object,
        required: false
    }
});

// Determine node classes depending on whether node is selected or executed
const nodeClass = computed(() => {
    const executionResults = store.getters.getExecutionResults[props.id];

    // Is Node selected or executed?
    const isSelected = store.getters.getSelectedNodeId === props.id || store.state.selectedNodeIds.includes(props.id);
    const isExecuted = executionResults && executionResults.success;
    const isFailed = executionResults && !executionResults.success;
    const isSkipped = !!store.state.executionSkips[props.id];
    
    // Get theme
    const currTheme = theme.global.name.value;

    return {
        'circle': true,
        'circle--selected-dark': isSelected && currTheme === 'dark',
        'circle--selected-light': isSelected && currTheme === 'light',
        'node--executed': isExecuted && !isFailed,
        'node--failed': isFailed,
        'node--skipped': isSkipped,
        'node--light': currTheme === 'light',
        'node--dark': currTheme === 'dark',
    };
});

// Check if any toolbar items present
const showToolbar = computed(() => {
    const toolbarItems = props.toolbarItems || {};
    return props.data.toolbarVisible && Object.keys(toolbarItems).length > 0;
});

// Node label text
const nodeLabel = computed(() => {
    const labelType = store.state.dataFlowSettings?.nodeLabelType;
    if (labelType === 'nodeName') {
        return props.data?.props?.alias || props.id;
    } else {
        return props.name;
    }
});

// Node tooltip text
const nodeTooltip = computed(() => {
    const labelType = store.state.dataFlowSettings?.nodeLabelType;
    if (labelType === 'nodeName') {
        return props.name;
    } else {
        return props.data?.props?.alias || 'Enter output name in properties';
    }
});

// Download tooltip text
const downloadTooltipText = computed(() => {
    return 'Download File';
});

// Check if this node has cached output
const hasCachedPDF = computed(() => {
    if (props.type !== 'agent') return false;
    return !!(props.data?.props?.cachedPDF);
});

// Dynamic cache tooltip based on node type and output mode
const cacheTooltipText = computed(() => {
    if (props.type === 'agent') {
        const outputMode = props.data?.props?.outputMode;
        return outputMode === 'tabular' ? 'Cache Table' : 'Cache Document';
    }
    return 'Cache PDF';
});

// Dynamic clear cache tooltip based on node type and output mode
const clearCacheTooltipText = computed(() => {
    if (props.type === 'agent') {
        const outputMode = props.data?.props?.outputMode;
        return outputMode === 'tabular' ? 'Clear Cached Table' : 'Clear Cached Document';
    }
    return 'Clear Cached PDF';
});

// Helper to format runtimes
function msToMinAndSec(ms) {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    
    if (minutes && seconds) return `${minutes}m ${seconds}s`;
    if (minutes) return `${minutes}m`;
    if (seconds) return `${seconds}s`;
    return '0s';
}

// Run node with timing and error handling
async function runNode() {
    // Clear notifications
    store.commit('setSuccessAlert', { text: '', show: false });
    store.commit('setValidationAlert', { text: '', show: false });

    // Execute
    const startTime = Date.now();
    try {
        await executeDataFlow(props.id);
        const execTime = Date.now() - startTime;
        
        // Check if any nodes failed during execution
        const executionResults = store.getters.getExecutionResults;
        const failedNodes = Object.entries(executionResults)
            .filter(([nodeId, result]) => result && !result.success)
            .map(([nodeId, result]) => ({ nodeId, alias: result.alias, error: result.error }));
        
        if (failedNodes.length > 0) {
            // Calculate approximate time when first failure occurred
            const totalNodes = Object.keys(executionResults).length;
            const failedNodeIndex = Object.keys(executionResults).findIndex(nodeId => 
                executionResults[nodeId] && !executionResults[nodeId].success
            );
            const approximateFailTime = Math.floor((execTime / totalNodes) * (failedNodeIndex + 1));
            
            const firstFailure = failedNodes[0];
            const nodeName = firstFailure.alias || firstFailure.nodeId;
            
            store.dispatch('displayValidationAlert', {
                message: `Execution failed at ${nodeName} after ${msToMinAndSec(approximateFailTime)}`,
                duration: 2000
            });
        } else {
            store.dispatch('displaySuccessAlert', {
                message: `Execution completed (${msToMinAndSec(execTime)})`,
                duration: 2000
            });
        }
    } catch (error) {
        const execTime = Date.now() - startTime;
        console.error('Node execution error:', error);
        store.dispatch('displayValidationAlert', {
            message: `Execution failed after ${msToMinAndSec(execTime)}`,
            duration: 2000
        });
    }
}

// Download output node file
async function downloadFile() {
    // Has this node been executed?
    const executionResult = store.getters.getExecutionResults[props.id];
    if (!executionResult) {
        alert('Must run node before downloading file');
        return;
    }

    // Regular file download from storage
        const { projectName, projectVersion, dataFlowName } = store.state;
        const nodeData = {
            id: props.id,
            type: props.type,
            props: props.data.props
        }
        klcService.saveOutputNodeFile(projectName, projectVersion, dataFlowName, nodeData);
    }

// Cache output for agent nodes
async function cachePDF() {
    const executionResult = store.getters.getExecutionResults[props.id];
    
    // Validate execution result exists
    if (!executionResult) {
        alert('Must run node before caching output');
        return;
    }
    
    // For agent nodes, validate based on output type
    if (props.type === 'agent') {
        const isTabular = executionResult.outputMode === 'tabular';
        if (!isTabular && !executionResult.pdfBuffer) {
            alert('Must run node before caching document');
            return;
        }
        // For tabular output, just check that execution was successful
        if (isTabular && !executionResult.success) {
            alert('Must run node successfully before caching table');
            return;
        }
    }

    // Update node props with cached output metadata
    const cachedPDF = {
        filePath: executionResult.filePath,
        fileName: executionResult.fileName,
        fileSize: executionResult.fileSize,
        reportType: executionResult.reportType,
        outputMode: executionResult.outputMode,
        downloadFormat: executionResult.downloadFormat,
        personaName: executionResult.personaName,
        cachedAt: new Date().toISOString()
    };
    
    // For agent nodes, store a snapshot of the persona configuration for change detection
    if (props.type === 'agent' && props.data.props.personaId) {
        try {
            const response = await klcService.getPersonas(
                store.state.projectName, 
                store.state.projectVersion
            );
            if (response.success && response.data) {
                const currentPersona = response.data.find(p => p.personaId === props.data.props.personaId);
                if (currentPersona) {
                    cachedPDF.personaSnapshot = {
                        userPrompt: currentPersona.userPrompt,
                        outputMode: currentPersona.outputMode,
                        downloadFormat: currentPersona.downloadFormat,
                        llmModel: currentPersona.llmModel,
                        selectedTools: currentPersona.selectedTools,
                        outputFields: currentPersona.outputFields || []
                    };
                }
            }
        } catch (err) {
            console.error('[Cache] Failed to snapshot persona:', err);
        }
    }
    
    const updatedProps = {
        ...props.data.props,
        cachedPDF: cachedPDF,
        personaUpdatedFlag: false
    };
    
    updateNodeData(props.id, {
        ...props.data,
        props: updatedProps
    });
    
    // Dynamic success message
    let message = 'Output cached successfully. Save the flow to persist. Will use cached result on re-execution.';
    if (props.type === 'agent') {
        const outputMode = executionResult.outputMode;
        message = outputMode === 'tabular' 
            ? 'Table cached successfully. Save the flow to persist. Will use cached table on re-execution.'
            : 'Document cached successfully. Save the flow to persist. Will use cached document on re-execution.';
    } else {
        message = 'PDF cached successfully. Save the flow to persist. Will use cached file on re-execution.';
    }
    
    store.dispatch('displaySuccessAlert', {
        message,
        duration: 3000
    });
}

// Clear cached output
function clearCachedPDF() {
    if (props.data.props?.cachedPDF) {
        const updatedProps = { ...props.data.props };
        delete updatedProps.cachedPDF;
        updatedProps.personaUpdatedFlag = false;
        
        updateNodeData(props.id, {
            ...props.data,
            props: updatedProps
        });
        
        // Dynamic message based on node type and output mode
        let message = 'Output will regenerate on next execution.';
        if (props.type === 'agent') {
            const outputMode = props.data.props?.outputMode;
            message = outputMode === 'tabular'
                ? 'Table will regenerate on next execution.'
                : 'Document will regenerate on next execution.';
        } else {
            message = 'PDF will regenerate on next execution.';
        }
        
        store.dispatch('displaySuccessAlert', {
            message,
            duration: 2000
        });
    }
}
</script>

<style lang="scss" scoped>
.circle {
    width: 125px;
    height: 125px;
    border-radius: 10%;
    border: 2px solid #999;
    
    i {
        font-size: 65px;
    }
}

.circle--selected-dark {
    border-color: lightgreen;
}

.circle--selected-light {
    border-color: darkgreen;
}

.node--dark {
    background-color: #222;
}

.node--light {
    background-color: #eee;
}

.node-label {
    font-size: 14pt;
    max-width: 95px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.node--executed i {
    color: rgb(var(--v-theme-success));
}

.node--failed i {
    color: red;
}

.node--skipped i {
    color: rgb(148 148 148);
    border-color: rgb(148 148 148);
}
</style>