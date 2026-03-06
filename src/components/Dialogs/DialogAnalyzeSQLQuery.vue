<template>
<v-dialog v-model="isDialogOpen" max-width="65%">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Analyze SQL Query</span>
        </v-card-title>
        <v-card-subtitle class="mb-4">
            <span>Review the recommended SQL query changes below. Click 'Accept Changes' to update your query, or 'Cancel' to keep the original.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">
            <!-- Recommended Changes Section -->
            <div class="mb-6 w-75">
                <h3 class="text-h6 mb-3">Recommended Changes</h3>

                <!-- Skeleton loader for changes -->
                <v-skeleton-loader v-if="!this.isDataLoaded" type="table-row-divider, table-row-divider, table-row-divider" class="mb-4"></v-skeleton-loader>
                
                <!-- Actual changes table or placeholder -->
                <template v-else>
                    <v-table v-if="changes.length > 0" class="border-sm" density="compact">
                        <thead>
                            <tr>
                                <th class="text-left">#</th>
                                <th class="text-left">Description</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(issue, index) in changes" :key="index">
                                <td>{{ index + 1 }}</td>
                                <td class="py-2">{{ issue }}</td>
                            </tr>
                        </tbody>
                    </v-table>
                    <v-card v-else variant="outlined" class="pa-4 text-medium-emphasis">
                        No changes recommended for this SQL query.
                    </v-card>
                </template>
            </div>

            <!-- Updated Query Section -->
            <div class="mb-4">
                <h3 class="text-h6 mb-3">Updated Query</h3>

                <!-- Skeleton loader for query -->
                <v-skeleton-loader v-if="!this.isDataLoaded" type="image" class="mb-4"></v-skeleton-loader>

                <!-- Actual query or placeholder -->
                <template v-else>
                    <v-card v-if="updatedQuery" variant="outlined" class="pa-2">
                        <pre class="query-text">{{ updatedQuery }}</pre>
                    </v-card>
                    <v-card v-else variant="outlined" class="pa-4 text-medium-emphasis">
                        No updated query available.
                    </v-card>
                </template>
            </div>

            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveDialog" :disabled="!updatedQuery">
                Accept Changes
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>
    
<script>
import klcService from '@/klcService';

export default {
    name: 'DialogAnalyzeSQLQuery',
    props: {
        nodeProps: Object
    },
    data() {
        return {
            isDialogOpen: false,
            isDataLoaded: false,
            changes: [],
            updatedQuery: '',
            showValidationAlert: false,
            validationAlertText: ''
        };
    },
    methods: {
        async openDialog(action) {
            // Reset state first
            this.isDataLoaded = false;
            this.changes = [];
            this.updatedQuery = '';
            this.showValidationAlert = false;
            this.isDialogOpen = true;

            // Create GenAI analysis
            const selectedNode = this.$store.state.selectedNode;
            const nodeData = { id: selectedNode.id, type: selectedNode.type, props: selectedNode.data.props };            
            const dataFlowSettings = this.$store.state.dataFlowSettings;
            const res = await klcService.analyzeSQLQuery(action, this.project.name, this.project.version, this.dataFlow.name, this.nodeId, nodeData, this.inputData, dataFlowSettings);

            // Unpack the response
            if (res.success) {
                const analysis = res.data.analysis || {};
                this.changes = analysis.changes || [];
                this.updatedQuery = (analysis.updatedQuery || '').trim();

            } else {
                this.validationAlertText = 'Backend error analyzing SQL query.';
                this.showValidationAlert = true;
            }

            // Set to loaded
            this.isDataLoaded = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            // Updated SQL query cannot be blank and is required
            if (this.updatedQuery === '') {
                this.validationAlertText = 'Error fetching updated SQL query. Please close this modal and try again.';
                this.showValidationAlert = true;
                return;
            }

            // If all checks passed, save decision table data
            this.isDialogOpen = false;
            this.nodeProps.queryText = this.updatedQuery;
        }
    },
    computed: {
        project() {
            return this.$store.getters.getProjectDetails;
        },
        dataFlow() {
            return this.$store.getters.getDataFlowDetails;
        },
        inputData() {
            // Get array of input nodes
            const nodeInputs = this.$store.getters.getSelectedNodeInputs;
            
            // Get execution results
            const executionResults = this.$store.getters.getExecutionResults;
            
            // Compile sample data for input nodes
            const inputData = nodeInputs.map((inputNode) => {
                const n = inputNode.value;
                const obj = { id: n.id, name: n.alias };
                if (executionResults[n.id]) {
                    const er = executionResults[n.id];
                    obj.headers = er.headers || [];
                    obj.sampleRows = (er.data || []).splice(0, 5);
                }
                return obj;
            }, {});

            // Return array of inputs and sample data
            return inputData;
        }
    }
}
</script>
    
<style scoped>
.query-text {
    white-space: pre-wrap;
    font-family: monospace;
    font-size: 14px;
    line-height: 1.5;
    overflow-x: auto;
}
</style>
