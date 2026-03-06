<template>
<v-navigation-drawer id="data-flow-sidebar" width="250" location="right" :rail="addNodesClosed" permanent floating>
    <v-list>
        <v-list-item title="Add DataFlow Nodes" subtitle="Drag nodes to canvas">
            <template v-slot:prepend>
                <v-icon @click="addNodesClosed = !addNodesClosed">mdi-menu</v-icon>
            </template>
        </v-list-item>
    </v-list>
    <v-divider></v-divider>
    <v-list id="data-flow-sidebar-nodes" class="my-2" :lines="false" nav :disabled="!canUpdate">
        <v-hover v-for="(node, i) in nodes" :key="i">
            <template v-slot:default="{ isHovering, props }">
                <v-tooltip :text="node.name">
                    <template v-slot:activator="{ props: tooltipProps }">
                        <v-list-item class="pa-2 mb-2 cursor-grab border-sm" v-bind="{ ...props, ...tooltipProps }" :draggable="true" @dragstart="onDragStart($event, node.event, store.getters.getDataFlowId)" :variant="isHovering ? 'tonal' : undefined">
                            <template v-slot:prepend>
                                <v-icon>{{ node.icon }}</v-icon>
                            </template>
                            <v-list-item-title>{{ node.name }}</v-list-item-title>
                        </v-list-item>
                    </template>
                </v-tooltip>
            </template>
        </v-hover>
    </v-list>
</v-navigation-drawer>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useStore } from 'vuex';
import useDragAndDrop from '@/js/useDnD';
import nodeProps from '@/data/dataFlowNodeProperties.json';

const store = useStore();
const { onDragStart } = useDragAndDrop();

const addNodesClosed = ref(true);

// Store the project type
const projectType = computed(() => { return store.state.projectType.toLowerCase() });

// Get environment parameters for AI features check
const envParameters = computed(() => { return store.state.envParameters });

// Filter and prepare node list array
const nodeList = computed(() => { 
    return Object.values(nodeProps)
        .filter((x) => {
            // Filter by project type
            const matchesProjectType = projectType.value === 'rules' ? x.rulesNode : x.etlNode;
            
            // Filter AI-required nodes if AI features are not enabled
            const isAIEnabled = envParameters.value?.enableGenAI === 'yes';
            const requiresAI = x.requiresAI === true;
            const meetsAIRequirement = !requiresAI || isAIEnabled;
            
            // Filter out hidden nodes
            const isNotHidden = !x.hidden;
            
            return matchesProjectType && meetsAIRequirement && isNotHidden;
        })
        .map((x) => { return { name: x.name, event: x.event, icon: x.icon }});
});

// Make node list observable
const nodes = ref(nodeList);

const canUpdate = computed(() => { return store.getters.getUserData.entitlements ? store.getters.getUserData.entitlements.updateProject : true });
</script>

<style lang="scss">
#data-flow-sidebar {
    .v-navigation-drawer__content {
        overflow-y: hidden !important;
    }
}

#data-flow-sidebar-nodes {
    height: 85%;
    overflow-y: auto;

    scrollbar-width: none; /* For Firefox */
    -ms-overflow-style: none; /* For Internet Explorer and Edge */
  
    &::-webkit-scrollbar {
        width: 0px; /* For Chrome, Safari, and Opera */
        background: transparent;
    }
}
</style>