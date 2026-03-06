<template>
<div>
    <DataFlowDefaultNode :id="id" :data="data" name="Decision Point" type="decision-point" icon="mdi-source-fork" :toolbarItems="toolbarItems" />
    <Handle type="target" :position="Position.Left" style="top: 62px;" />
    <v-tooltip v-for="(handle, index) in sourceHandles" :key="handle.id" :text="handle.label" location="end">
        <template v-slot:activator="{ props: tooltipProps }">
            <Handle
                :id="handle.id"
                type="source"
                :position="Position.Right"
                :style="{ top: handle.top + 'px' }"
                v-bind="tooltipProps"
            />
        </template>
    </v-tooltip>
</div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { Handle, Position } from '@vue-flow/core';
import DataFlowDefaultNode from '@/components/VueFlowNodes/DataFlowDefaultNode';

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

const toolbarItems = ref({
    run: true,
    delete: true
});

const NODE_HEIGHT = 125;

const sourceHandles = computed(() => {
    const branches = props.data?.props?.branches || [];
    // Always include configured branches + default
    const handleCount = branches.length + 1; // +1 for default
    const spacing = NODE_HEIGHT / (handleCount + 1);

    const handles = branches.map((branch, index) => {
        const label = branch.label || `Branch ${index + 1}`;
        return {
            id: `branch-${index}`,
            label,
            top: spacing * (index + 1)
        };
    });

    // Add default handle at the bottom
    handles.push({
        id: 'branch-default',
        label: props.data?.props?.defaultBranch || 'Default',
        top: spacing * (branches.length + 1)
    });

    return handles;
});
</script>
