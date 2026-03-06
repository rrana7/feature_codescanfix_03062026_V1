<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />

    <!-- Supplemental Node Properties -->

    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Union Type <span class="text-red">*</span>
                <v-tooltip :text="'Select either UNION ALL or UNION based on whether you want to include duplicate records in the output.'">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
            </v-tooltip>
        </v-list-item-title>
        <v-select label="" v-model="nodeProps.unionType" :items="['UNION ALL', 'UNION']" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

</v-list>
</template>

<script>
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';

import { validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import optionalFieldsMixin from '@/mixins/optionalFieldsMixin';

export default {
    name: 'DataFlowSQLUnionProperties',
    mixins: [optionalFieldsMixin],
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            selectedInput: null,
            allowableCacheDFOptions: [
                { title: "None", value: null },
                { title: "Yes", value: true },
                { title: "No", value: false }
            ],
            requiredFields: ['unionType'],
            analyzeOptions: [
                { title: 'Identify and Resolve Issues', action: 'identify_issues', icon: 'mdi-bug-check' },
                { title: 'Identify Best Practice Recommendations', action: 'best_practices', icon: 'mdi-star-check' }
            ]
        };
    },
    methods: {
        getNodeType() {
            return 'sql-union';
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
