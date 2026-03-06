<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Source Name <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.sourceName" :items="nodeInputs" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.sourceName">
        <v-list-item-title class="mb-2">Column Mapping <span class="text-red">*</span></v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeColumnMappingPreview" @click="openMapColumnsDialog()" placeholder="Define column transform..." prepend-inner-icon="mdi-map" variant="outlined" readonly hide-details density="comfortable"></v-text-field>
        
        <!-- Dialog for mapping columns -->
        <DialogMapColumns ref="mapColumnsDialog" :nodeProps="nodeProps" />
    </v-list-item>
</v-list>
</template>

<script>
import DialogMapColumns from '@/components/Dialogs/DialogMapColumns';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';

import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowMergeProperties',
    components: {
        DialogMapColumns,
        DataFlowCoreProperties
    },
    data() {
        return {
            requiredFields: ["alias", "sourceName", "columnMapping"]
        };
    },
    methods: {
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
        openMapColumnsDialog() {
            const childComponent = this.$refs.mapColumnsDialog;
            if (childComponent && childComponent.openMapColumnsDialog) {
                childComponent.openMapColumnsDialog();
            }
        },
        initializeData() {
            setTimeout(() => {
                // Default source name if connected
                if (this.nodeInputs.length > 0) {
                    this.nodeProps.sourceName = this.nodeInputs[0].value;
                } else {
                    this.nodeProps.sourceName = null;
                }
            }, 100);
        },
        filterOutputName(event) {
            const pattern = 'a-z0-9_';
            const newValue = event.target.value;
            this.nodeProps.alias = filterInputValue(newValue, pattern);
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        }
    },
    computed: {
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        nodeColumnMappingPreview() {
            const mappingLength = (this.nodeProps.columnMapping || []).filter((x) => x.include).length;
            if (mappingLength > 0) {
                return `${ mappingLength } Columns`;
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
