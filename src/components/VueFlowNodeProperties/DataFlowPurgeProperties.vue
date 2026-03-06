<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Target Node <span class="text-red">*</span></v-list-item-title>
        <v-autocomplete label="" :items="nodeInputs" v-model="nodeProps.targetNode" variant="outlined" auto-select-first hide-details clearable density="comfortable"></v-autocomplete>
    </v-list-item>
</v-list>
</template>

<script>
import { updateNodeData, findNodePropValue, getNodesAndEdges } from '@/js/dataFlowFunctions';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { getFieldTooltips } from '@/js/dataValidationFunctions';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';

export default {
    name: 'DataFlowPurgeProperties',
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            requiredFields: ['alias', 'targetNode']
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
            const finalList = [];
            
            // Get connecting nodes and add to list
            const inputs = this.$store.getters.getSelectedNodeInputs;
            for (const input of inputs) {
                finalList.push(input);

                // Additional logic if the node has children
                if (input.value.type === 'invoke-service') {
                    const { nodes } = getNodesAndEdges();
                    const inputNode = nodes.filter((x) => x.id == input.value.id)[0];
                    if (inputNode) {
                        const serviceType = inputNode.data.props.serviceType;
                        
                        if (serviceType === 'dataflow') {
                            const dataFlowName = inputNode.data.props.dataFlowName || '';
                            const execResults = this.$store.state.executionResults[dataFlowName] || {};
                            
                            // Loop over children and add to output list
                            const childNodeIds = Object.keys(execResults);
                            for (const childNodeId of childNodeIds) {
                                const childNode = execResults[childNodeId];
                                finalList.push({
                                    title: childNode.alias,
                                    value: {
                                        id: childNode.nodeId,
                                        alias: childNode.alias
                                    }
                                });
                            }
                        }
                    }
                }
            }

            // Add the current value if not in list
            const targetNode = this.nodeProps.targetNode;
            if (targetNode) {
                const inOptions = finalList.some((x) => x.title === targetNode.alias);
                if (!inOptions) {
                    finalList.push({
                        title: targetNode.alias,
                        value: targetNode
                    });
                }
            }

            return finalList;
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        }
    }
}
</script>
