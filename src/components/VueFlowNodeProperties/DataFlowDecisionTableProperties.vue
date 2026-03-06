<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2" v-if="projectType === 'rules'">
        <v-list-item-title class="mb-2">Process Name <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.processId" :items="processNodes" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Source Name <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.sourceName" :items="nodeInputs" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Decision Table <span class="text-red">*</span></v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeDecisionTablePreview" @click="openCreateDecisionTableDialog()" placeholder="Define decision table rules..." prepend-inner-icon="mdi-table-edit" variant="outlined" readonly hide-details density="comfortable"></v-text-field>
        
        <!-- Dialog for creating decision table -->
        <DialogCreateDecisionTable ref="createDecisionTableDialog" :nodeProps="nodeProps" />
    </v-list-item>
</v-list>
</template>

<script>
import DialogCreateDecisionTable from '@/components/Dialogs/DialogCreateDecisionTable';
import { updateNodeData, findNodePropValue, getProcessNodes, updateNodeParent } from '@/js/dataFlowFunctions';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';

export default {
    name: 'DataFlowDecisionTableProperties',
    components: {
        DialogCreateDecisionTable,
        DataFlowCoreProperties
    },
    data() {
        return {
            processNodes: [],
            requiredFields: {
                'etl': ['alias', 'sourceName', 'decisionTable'],
                'rules': ['alias', 'processId', 'sourceName', 'decisionTable']
            }
        };
    },
    methods: {
        saveNodeProperties() {
            const requiredFields = this.requiredFields[this.projectType];

            // Check for all required field values
            const np = this.nodeProps;
            for (const rf of requiredFields) {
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
            
            // Set parent node id if applicable
            if (np.processId) {
                updateNodeParent(nodeId, np.processId);
            }

            return { success: true };
        },
        openCreateDecisionTableDialog() {
            const childComponent = this.$refs.createDecisionTableDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        },
        initializeData() {
            setTimeout(() => {
                // Reset decision table if input changed
                const sourceName = this.nodeProps.sourceName;
                if (sourceName && sourceName.id) {
                    const nodeInputs = this.$store.getters.getSelectedNodeInputs;
                    
                    // Does current source name existing in new inputs?
                    const hasSourceName = nodeInputs.some((x) => x.value.id === sourceName.id);
                    
                    // If not, clear source name
                    if (!hasSourceName) {
                        this.nodeProps.sourceName = null;
                        this.nodeProps.decisionTable = null;
                    }
                }

                // Default source name if connected
                if (this.nodeInputs.length > 0) {
                    this.nodeProps.sourceName = this.nodeInputs[0].value;
                } else {
                    this.nodeProps.sourceName = null;
                }

                // Set process nodes
                this.processNodes = getProcessNodes();

                // Reset current process if necessary
                const hasCurrentProcess = this.processNodes.some((x) => x.value === this.nodeProps.processId);
                if (!hasCurrentProcess) {
                    this.nodeProps.processId = null;
                }
            }, 100);
        },
        filterInputField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        }
    },
    computed: {
        projectType() {
            const pt = this.$store.state.projectType || 'etl';
            return pt.toLowerCase();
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
        nodeDecisionTablePreview() {
            const numRules = ((this.nodeProps.decisionTable || {}).rules || []).length;
            if (numRules > 0) {
                return `${ numRules } Rules`;
            } else {
                return null;
            }
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        }
    },
    watch: {
        nodeId() {
            this.initializeData();
        }
    },
    mounted() {
        this.initializeData();
    }
}
</script>
