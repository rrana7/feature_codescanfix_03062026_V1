<template>
<div>
    <!-- Warning icon when persona no longer exists -->
    <v-tooltip text="Node persona no longer exists, please reconfigure in order to execute" location="top">
        <template v-slot:activator="{ props: tooltipProps }">
            <v-icon
                v-if="isPersonaMissing"
                v-bind="tooltipProps"
                color="warning"
                size="20"
                class="persona-warning-icon"
            >mdi-alert-circle</v-icon>
        </template>
    </v-tooltip>
    
    <!-- Info icon when persona has been updated -->
    <v-tooltip text="Persona has been updated since last execution. Cached results may be outdated." location="top">
        <template v-slot:activator="{ props: tooltipProps }">
            <v-icon
                v-if="isPersonaUpdated"
                v-bind="tooltipProps"
                color="warning"
                size="20"
                class="persona-updated-icon"
            >mdi-information-outline</v-icon>
        </template>
    </v-tooltip>
    
    <DataFlowDefaultNode 
        :id="id" 
        :data="data" 
        name="Agent Node" 
        type="agent" 
        icon="mdi-robot-outline" 
        :toolbarItems="toolbarItems" 
    />
    <Handle type="target" :position="Position.Left" style="top: 62px;" />
    <Handle v-if="isTabularOutput" type="source" :position="Position.Right" style="top: 62px;" />
</div>
</template>

<script setup>
import { computed } from 'vue';
import { Handle, Position } from '@vue-flow/core';
import DataFlowDefaultNode from '@/components/VueFlowNodes/DataFlowDefaultNode';
import { useStore } from 'vuex';

const store = useStore();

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

// Determine if the output mode is tabular to show source handle (allows downstream connections)
const isTabularOutput = computed(() => {
    const outputMode = props.data?.props?.outputMode;
    return outputMode === 'tabular';
});

// Detect stale persona reference (persona was deleted after node was configured)
const isPersonaMissing = computed(() => {
    const personaId = props.data?.props?.personaId;
    const personaName = props.data?.props?.personaName;
    // Persona is stale when ID is set but name was cleared by properties panel validation
    return !!personaId && !personaName;
});

// Detect if persona has been updated since cache was created
const isPersonaUpdated = computed(() => {
    // The properties panel sets this flag when it detects persona updates
    return props.data?.props?.personaUpdatedFlag === true;
});

const toolbarItems = {
    run: true,
    download: true,
    cache: true,
    clearCache: true,
    delete: true
}
</script>

<style scoped>
.persona-warning-icon {
    position: absolute;
    top: -10px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10;
}

.persona-updated-icon {
    position: absolute;
    top: -10px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10;
}
</style>
