<template>
<div>
    <DataFlowDefaultNode :id="id" :data="data" name="DB Input" type="input-database" icon="mdi-database-arrow-right-outline" :toolbarItems="toolbarItems" />
    <!-- <Handle type="target" :position="Position.Left" style="top: 62px;" /> -->
    <Handle type="source" :position="Position.Right" style="top: 62px;" />
</div>
</template>

<script setup>
import { ref } from 'vue';
import { Handle, Position } from '@vue-flow/core';
import DataFlowDefaultNode from '@/components/VueFlowNodes/DataFlowDefaultNode';

defineProps({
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
</script>