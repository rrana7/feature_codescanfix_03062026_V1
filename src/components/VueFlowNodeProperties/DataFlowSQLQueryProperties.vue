<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Query Text <span class="text-red">*</span>
            <v-tooltip :text="fieldTooltips.queryText">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
            
            <!-- Button to analyze the SQL query -->
            <v-menu v-if="envParameters?.enableGenAI === 'yes'" location="bottom end">
                <template v-slot:activator="{ props }">
                    <v-tooltip text="Analyze SQL query using generative AI">
                        <template v-slot:activator="{ props: tooltipProps }">
                            <v-icon class="ma-2 text-h6" style="float: right;" v-bind="{ ...props, ...tooltipProps }">mdi-robot-outline</v-icon>
                        </template>
                    </v-tooltip>
                </template>
                <v-list class="border-sm">
                    <v-list-item v-for="(item, index) in analyzeOptions" :key="index" @click="openAnalyzeSQLQueryDialog(item.action)" :prepend-icon="item.icon">{{ item.title }}</v-list-item>
                </v-list>
            </v-menu>

            <!-- Dialog for displaying SQL query GenAI analysis -->
            <DialogAnalyzeSQLQuery ref="analyzeSQLQueryDialog" :nodeProps="nodeProps" />
        </v-list-item-title>

        <div style="position: relative;">
            <!-- Regular v-textarea -->
            <v-textarea label="" v-model="nodeProps.queryText" :rows="10" variant="outlined" @input="filterTextField($event, 'queryText')" hide-details no-resize clearable />

            <!-- Button to open Dialog, positioned at the bottom right of the textarea -->
            <v-btn icon @click="openSqlQueryEditDialog" class="btn-expand-textarea" variant="text">
                <v-icon>mdi-arrow-expand-all</v-icon>
            </v-btn>

            <!-- Dialog with expanded v-textarea -->
            <DialogSQLQueryEditor ref="sqlQueryEditDialog" :nodeProps="nodeProps" />
        </div>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="shouldShowField('cacheDF')">
        <v-list-item-title class="mb-2">Cache DataFrame
            <v-tooltip text="Cache the data frame in memory for faster subsequent access">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-checkbox v-model="nodeProps.cacheDF" label="Enable DataFrame Caching" hide-details density="comfortable"></v-checkbox>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="shouldShowField('dataFileLocation')">
        <v-list-item-title class="mb-2">Data File Location
            <v-tooltip :text="fieldTooltips.dataFileLocation">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.dataFileLocation" @input="filterTextField($event, 'dataFileLocation')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>
</v-list>
</template>

<script>
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import optionalFieldsMixin from '@/mixins/optionalFieldsMixin';
import DialogSQLQueryEditor from '@/components/Dialogs/DialogSQLQueryEditor';
import DialogAnalyzeSQLQuery from '@/components/Dialogs/DialogAnalyzeSQLQuery';

export default {
    name: 'DataFlowSQLQueryProperties',
    mixins: [optionalFieldsMixin],
    components: {
        DataFlowCoreProperties,
        DialogSQLQueryEditor,
        DialogAnalyzeSQLQuery
    },
    data() {
        return {
            selectedInput: null,
            allowableCacheDFOptions: [
                { title: "None", value: null },
                { title: "Yes", value: true },
                { title: "No", value: false }
            ],
            requiredFields: ['alias', 'queryText'],
            analyzeOptions: [
                { title: 'Identify and Resolve Issues', action: 'identify_issues', icon: 'mdi-bug-check' },
                { title: 'Identify Best Practice Recommendations', action: 'best_practices', icon: 'mdi-star-check' }
            ]
        };
    },
    methods: {
        // Implement abstract methods from mixin
        getNodeType() {
            return 'sql-query';
        },
        
        getValidFields() {
            return ['cacheDF', 'dataFileLocation'];
        },
        saveNodeProperties() {
            // Check for all required field values
            const np = this.nodeProps;
            for (const rf of this.requiredFields) {
                if (!np[rf] || (Array.isArray(np[rf]) && np[rf].length == 0)) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', this.nodeProps.alias)) {
                return { success: false, err: `Output name "${ this.nodeProps.alias }" already used for another node.` };
            }

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);
            
            return { success: true };
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        },
        openSqlQueryEditDialog() {
            const childComponent = this.$refs.sqlQueryEditDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        },
        openAnalyzeSQLQueryDialog(action) {
            const childComponent = this.$refs.analyzeSQLQueryDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog(action);
            }
        }
    },
    computed: {
        envParameters() { 
            return this.$store.state.envParameters;
        },
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        }
    }
}
</script>

<style lang="scss" scoped>
.btn-expand-textarea {
    position: absolute;
    bottom: 5px;
    right: 5px;
    z-index: 1;
    font-size: 12px;
    width: 40px;
    height: 40px;
}
</style>
