<template>
<v-card class="px-2 py-4 mb-4" variant="flat">
    <v-card-title>Node Id</v-card-title>
    <v-card-subtitle v-if="selectedNodeId">{{ selectedNodeId }}</v-card-subtitle>
    <v-card-subtitle v-if="!selectedNodeId && selectedNodeIds.length > 0">Multiple nodes have been selected</v-card-subtitle>
    <v-card-subtitle v-if="!selectedNodeId && selectedNodeIds.length === 0">Select a node to display node id</v-card-subtitle>
</v-card>
<v-divider></v-divider>
<v-card class="px-2 py-2 mb-4 clickable-during-loading" variant="flat">
    <v-card-title class="mb-0">
        <span>Properties</span>
        <v-btn data-cy="save-node" class="mx-2 float-right" variant="text" @click="saveNodeProperties" :disabled="!selectedNodeId">
            <v-icon>mdi-content-save-outline</v-icon>
        </v-btn>
    </v-card-title>
    <v-card-text>
        <v-list class="pa-0">
            <!-- Success alert -->
            <v-list-item class="pa-2 mb-2" v-if="showSuccessAlert">
                <v-alert density="compact" text="Saved node properties." type="success"></v-alert>
            </v-list-item>

            <!-- Validation alert for issues -->
            <v-list-item class="pa-2 mb-2" v-if="showValidationAlert">
                <v-alert density="compact" :text="validationAlertText" type="error"></v-alert>
            </v-list-item>
            
            <!-- Input File Node Properties -->
            <DataFlowInputFileProperties v-if="selectedNodeType == 'input-file'" ref="input-file" />

            <!-- Input Database Connection Node Properties -->
            <DataFlowInputDatabaseProperties v-if="selectedNodeType == 'input-database'" ref="input-database" />
            
            <!-- Output File Node Properties -->
            <DataFlowOutputFileProperties v-if="selectedNodeType == 'output-file'" ref="output-file" />

            <!-- Output Database Connection Node Properties -->
            <DataFlowOutputDatabaseProperties v-if="selectedNodeType == 'output-database'" ref="output-database" />

            <!-- Data Merge Node Properties -->
            <DataFlowTransformProperties v-if="selectedNodeType == 'data-transform'" ref="data-transform" />

            <!-- Data Merge Node Properties -->
            <DataFlowMergeProperties v-if="selectedNodeType == 'data-merge'" ref="data-merge" />
            
            <!-- SQL Query Node Properties -->
            <DataFlowSQLQueryProperties v-if="selectedNodeType == 'sql-query'" ref="sql-query" />
    
            <!-- Invoke Service Node Properties -->
            <DataFlowInvokeServiceProperties v-if="selectedNodeType == 'invoke-service'" ref="invoke-service" />

            <!-- Decision Table Node Properties -->
            <DataFlowDecisionTableProperties v-if="selectedNodeType == 'decision-table'" ref="decision-table" />

            <!-- Data Filter Node Properties -->
            <DataFlowFilterProperties v-if="selectedNodeType == 'data-filter'" ref="data-filter" />

            <!-- Process Node Properties -->
            <DataFlowProcessProperties v-if="selectedNodeType == 'process'" ref="process" />

            <!-- Pre Condition Node Properties -->
            <DataFlowFilterProperties v-if="selectedNodeType == 'pre-condition'" ref="pre-condition" />

            <!-- Data Purge Node Properties -->
            <DataFlowPurgeProperties v-if="selectedNodeType == 'data-purge'" ref="data-purge" />

            <!-- Data Purge Node Properties -->
            <DataFlowReplicateProperties v-if="selectedNodeType == 'replicate-file'" ref="replicate-file" />

            <!-- SQL Union Node Properties -->
            <DataFlowSQLUnionProperties v-if="selectedNodeType == 'sql-union'" ref="sql-union" />

            <!-- Agent Node Properties -->
            <DataFlowAgentProperties v-if="selectedNodeType == 'agent'" ref="agent" />

            <!-- Decision Point Node Properties -->
            <DataFlowDecisionPointProperties v-if="selectedNodeType == 'decision-point'" ref="decision-point" />
            
            <!-- If multiple selected -->
            <v-list-item class="pa-2 mb-2" v-if="!selectedNodeId && selectedNodeIds.length > 0">
                <v-list-item-subtitle>Multiple nodes have been selected</v-list-item-subtitle>
            </v-list-item>

            <!-- Default, if nothing is selected -->
            <v-list-item class="pa-2 mb-2" v-if="!selectedNodeId && selectedNodeIds.length === 0">
                <v-list-item-subtitle>Select a node to display node properties</v-list-item-subtitle>
            </v-list-item>
        </v-list>
    </v-card-text>
</v-card>
</template>

<script>
import DataFlowInputFileProperties from '@/components/VueFlowNodeProperties/DataFlowInputFileProperties';
import DataFlowInputDatabaseProperties from '@/components/VueFlowNodeProperties/DataFlowInputDatabaseProperties';
import DataFlowTransformProperties from '@/components/VueFlowNodeProperties/DataFlowTransformProperties';
import DataFlowMergeProperties from '@/components/VueFlowNodeProperties/DataFlowMergeProperties';
import DataFlowSQLQueryProperties from '@/components/VueFlowNodeProperties/DataFlowSQLQueryProperties';
import DataFlowOutputFileProperties from '@/components/VueFlowNodeProperties/DataFlowOutputFileProperties';
import DataFlowOutputDatabaseProperties from '@/components/VueFlowNodeProperties/DataFlowOutputDatabaseProperties';
import DataFlowInvokeServiceProperties from '@/components/VueFlowNodeProperties/DataFlowInvokeServiceProperties';
import DataFlowDecisionTableProperties from '@/components/VueFlowNodeProperties/DataFlowDecisionTableProperties';
import DataFlowFilterProperties from '@/components/VueFlowNodeProperties/DataFlowFilterProperties';
import DataFlowProcessProperties from '@/components/VueFlowNodeProperties/DataFlowProcessProperties';
import DataFlowPurgeProperties from '@/components/VueFlowNodeProperties/DataFlowPurgeProperties';
import DataFlowReplicateProperties from '@/components/VueFlowNodeProperties/DataFlowReplicateProperties';
import DataFlowSQLUnionProperties from '@/components/VueFlowNodeProperties/DataFlowSQLUnionProperties';
import DataFlowAgentProperties from '@/components/VueFlowNodeProperties/DataFlowAgentProperties';
import DataFlowDecisionPointProperties from '@/components/VueFlowNodeProperties/DataFlowDecisionPointProperties';

export default {
    name: 'NavBarNodeProperties',
    components: {
        DataFlowInputFileProperties,
        DataFlowInputDatabaseProperties,
        DataFlowOutputFileProperties,
        DataFlowOutputDatabaseProperties,
        DataFlowTransformProperties,
        DataFlowMergeProperties,
        DataFlowSQLQueryProperties,
        DataFlowInvokeServiceProperties,
        DataFlowDecisionTableProperties,
        DataFlowFilterProperties,
        DataFlowProcessProperties,
        DataFlowPurgeProperties,
        DataFlowReplicateProperties,
        DataFlowSQLUnionProperties,
        DataFlowAgentProperties,
        DataFlowDecisionPointProperties
    },
    data() {
        return {
            currentNodeProp: null,
            textAreaDialog: false,
            showSuccessAlert: false,
            showValidationAlert: false,
            validationAlertText: ''
        };
    },
    methods: {
        async saveNodeProperties() {
            const childComponent = this.$refs[this.selectedNodeType];
            if (childComponent && childComponent.saveNodeProperties) {
                // Clear existing alerts
                this.showSuccessAlert = false;
                this.showValidationAlert = false;

                // Call child function
                const result = await childComponent.saveNodeProperties();

                // Set alerts as required
                if (result.success) {
                    this.showSuccessAlert = true;
                } else {
                    this.validationAlertText = result.err;
                    this.showValidationAlert = true;
                }
            }
        },
    },
    computed: {
        selectedNodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        selectedNodeIds() {
            return this.$store.state.selectedNodeIds || [];
        },
        selectedNodeType() {
            return this.$store.getters.getSelectedNodeType;
        }
    },
    watch: {
        selectedNodeId() {
            // Clear existing alerts
            this.showSuccessAlert = false;
            this.showValidationAlert = false;
        }
    },
}
</script>