<template>
<div>
    <div>
        <v-tooltip :text="nodeTooltip">
            <template v-slot:activator="{ props }">
                <v-card :class="nodeClass" v-bind="props" :width="data.width" :height="data.height">
                    <v-card-text class="d-flex justify-center align-center">
                        <v-icon icon="mdi-group"></v-icon><span class="node-label">{{ nodeLabel }}</span>
                    </v-card-text>
                    <v-divider></v-divider>
                </v-card>
            </template>
        </v-tooltip>
    </div>

    <NodeToolbar :is-visible="data.toolbarVisible" :position="data.toolbarPosition">
        <v-card class="pa-2 opacity-50" variant="flat">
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
import { deleteNode } from '@/js/dataFlowFunctions';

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
});

// Node label text
const nodeLabel = computed(() => {
    const labelType = store.state.dataFlowSettings?.nodeLabelType;
    if (labelType === 'nodeName') {
        return props.data?.props?.alias || props.id;
    } else {
        return 'Process';
    }
});

// Node tooltip text
const nodeTooltip = computed(() => {
    const labelType = store.state.dataFlowSettings?.nodeLabelType;
    if (labelType === 'nodeName') {
        return 'Process';
    } else {
        return props.data?.props?.alias || 'Enter output name in properties';
    }
});

// Determine node classes depending on whether node is selected or executed
const nodeClass = computed(() => {
    // Is Node selected or executed?
    const isSelected = store.getters.getSelectedNodeId === props.id || store.state.selectedNodeIds.includes(props.id);
    
    // Get theme
    const currTheme = theme.global.name.value;

    return {
        'circle': true,
        'circle--selected-dark': isSelected && currTheme === 'dark',
        'circle--selected-light': isSelected && currTheme === 'light',
        'node--light': currTheme === 'light',
        'node--dark': currTheme === 'dark',
    };
});
</script>

<style lang="scss" scoped>
.circle {
    border-radius: 15px;
    border: 2px solid #999;
    
    i {
        font-size: 32px;
    }
}

.circle--selected-dark {
    border-color: lightgreen;
}

.circle--selected-light {
    border-color: darkgreen;
}

.node--dark {
    background-color: #111;
}

.node--light {
    background-color: #fff;
}

.node-label {
    font-size: 14pt;
    padding: 0 15px;
}
</style>