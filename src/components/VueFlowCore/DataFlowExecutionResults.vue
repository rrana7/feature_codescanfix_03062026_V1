<template>
<v-card class="pa-2 clickable-during-loading" :class="executionResultsCardClass" :variant="executionResultsCardVariant">
    <v-card-title class="d-flex align-center justify-space-between">
        <span>Execution Results</span>
        <div class="d-flex align-center" v-if="executedFlows.length > 1">
            <span class="current-flow-label">Current Flow:</span>
            <v-select class="current-flow-select" label="" v-model="$store.state.selectedExecutionFlow" :items="executedFlows" density="compact" variant="outlined" hide-details></v-select>
        </div>
    </v-card-title>
    <v-card-text class="border-md pa-0 mx-4 mb-4">
        <div v-if="$store.state.selectedExecutionResult">
            <v-tabs :class="tabsClass" v-model="$store.state.selectedExecutionResult" slider-color="grey" next-icon="mdi-arrow-right-bold-box-outline" prev-icon="mdi-arrow-left-bold-box-outline" show-arrows>
                <v-tab data-cy="execution-result-tab" v-for="(value, key) in currExecutionResults" :prepend-icon="value.pdfBuffer ? 'mdi-file-pdf-box' : value.docxBuffer ? 'mdi-file-word-outline' : value.xlsxBuffer ? 'mdi-file-excel-outline' : value.xmlContent ? 'mdi-xml' : 'mdi-table'" :key="key" :value="key" :text="value.alias" class="text-none results-tab clickable-during-loading"></v-tab>
            </v-tabs>
            <v-tabs-window v-model="$store.state.selectedExecutionResult" mandatory>
                <v-tabs-window-item v-for="(value, key) in currExecutionResults" :key="key" :value="key">
                    <DataFlowExecutionResult v-if="value.success" :tabName="value.alias" :items="value.data" :headers="value.headers" :showActions="false" :pdfBuffer="value.pdfBuffer" :fileName="value.fileName" :xmlContent="value.xmlContent" :docxBuffer="value.docxBuffer" :xlsxBuffer="value.xlsxBuffer" :downloadFormat="value.downloadFormat" :nodeId="key" :thinkingSteps="value.thinkingSteps" :personaName="value.personaName" />
                    <DataFlowExecutionFailure v-if="!value.success" :tabName="value.alias" :error="value.error" />
                </v-tabs-window-item>
            </v-tabs-window>
        </div>
        <div v-if="!$store.state.selectedExecutionResult" class="pa-4">
            Execute a node above to be able to view results.
        </div>
    </v-card-text>
</v-card>
</template>

<script setup>
import { computed, watch } from 'vue';
import { useStore } from 'vuex';
import { useTheme } from 'vuetify';
import DataFlowExecutionResult from '@/components/VueFlowCore/DataFlowExecutionResult';
import DataFlowExecutionFailure from '@/components/VueFlowCore/DataFlowExecutionFailure';

const store = useStore();
const theme = useTheme();

// Computed property for execution results card variant based on theme
const executionResultsCardVariant = computed(() => {
    return theme.global.name.value === 'dark' ? 'tonal' : 'flat';
});

// Computed property for execution results card class based on theme
const executionResultsCardClass = computed(() => {
    return theme.global.name.value === 'light' ? 'execution-results-card--light' : '';
});

// Determine node classes depending on whether node is selected or executed
const tabsClass = computed(() => {
  return {
    'result-tabs--light': theme.global.name.value === 'light',
    'result-tabs--dark': theme.global.name.value === 'dark',
  };
});

// Executed flows
const executedFlows = computed(() => {
    const executionResults = store.state.executionResults;
    return Object.getOwnPropertyNames(executionResults);
});

// Execution tabs for selected flow
const currExecutionResults = computed(() => {
    const executionResults = store.state.executionResults;
    const selectedExecutionFlow = store.state.selectedExecutionFlow;
    if (selectedExecutionFlow) {
        return executionResults[selectedExecutionFlow];
    } else {
        return {};
    }
});

// Selected flow
watch(currExecutionResults, (newValue) => {
    store.commit('updateSelectedExecutionResult', '');
    setTimeout(() => {
        const nodeIds = Object.keys(newValue);
        const currNode = nodeIds.length > 0 ? nodeIds[nodeIds.length - 1] : '';
        store.commit('updateSelectedExecutionResult', currNode);
    }, 50);
});
</script>

<style lang="scss" scoped>
.execution-results-card--light {
    border: 1px solid #aaa;
}

.result-tabs--light {
    background-color: #eee;
}

.result-tabs--dark {
    background-color: #333;
}

.results-tab {
    border-right: 1px solid;
    border-bottom: 1px solid;
    border-color: rgba(var(--v-border-color), var(--v-border-opacity));
}

.v-tab--selected {
    color: rgb(var(--v-theme-success));
    border-bottom: 1px solid rgb(var(--v-theme-success));
}

.current-flow-label {
    margin-top: 2px;
    margin-right: 4px;
    font-size: 14px;
}

.current-flow-select {
    max-width: 200px;
}

.current-flow-select :deep(.v-field__input) {
    padding: 4px 4px 4px 12px;
    min-height: 28px;
    font-size: 14px;
}
</style>