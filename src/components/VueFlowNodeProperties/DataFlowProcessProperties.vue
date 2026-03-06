<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
</v-list>
</template>

<script>
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';

export default {
    name: 'DataFlowProcessProperties',
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            requiredFields: ['alias']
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
        }
    }
}
</script>