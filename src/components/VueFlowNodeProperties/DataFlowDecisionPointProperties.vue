<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />

    <!-- Source Name -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Source Name <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.sourceName" :items="nodeInputs" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <!-- Routing Mode -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Routing Mode <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.routingMode" :items="routingModeOptions" item-title="name" item-value="value" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-divider class="my-4"></v-divider>

    <!-- Branches -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">
            Branches
            <v-btn class="ml-2" variant="text" size="small" @click="addBranch">
                <v-icon>mdi-plus-circle-outline</v-icon> Add Branch
            </v-btn>
        </v-list-item-title>
    </v-list-item>

    <!-- Branch Cards -->
    <v-list-item v-for="(branch, branchIndex) in nodeProps.branches" :key="branchIndex" class="pa-2 mb-2">
        <v-card class="pa-3 border-sm" variant="outlined">
            <v-card-title class="pa-0 mb-2 d-flex align-center">
                <span class="text-body-2 flex-grow-1">Branch {{ branchIndex + 1 }}</span>
                <v-btn icon variant="text" size="small" class="ml-2" @click="removeBranch(branchIndex)">
                    <v-icon color="red">mdi-close-circle-outline</v-icon>
                </v-btn>
            </v-card-title>

            <!-- Conditions for this branch -->
            <div v-for="(condition, condIndex) in branch.conditions" :key="condIndex" class="mb-2">
                <v-card class="pa-2" variant="flat">
                    <div class="d-flex align-center mb-1">
                        <span class="text-caption">Condition {{ condIndex + 1 }}</span>
                        <v-spacer></v-spacer>
                        <v-btn icon variant="text" size="x-small" @click="removeCondition(branchIndex, condIndex)">
                            <v-icon size="small">mdi-close</v-icon>
                        </v-btn>
                    </div>

                    <v-autocomplete
                        label="Attribute"
                        :items="dataModelAttributes"
                        item-title="name"
                        item-value="value"
                        v-model="condition.attribute"
                        variant="outlined"
                        auto-select-first
                        hide-details
                        density="compact"
                        class="mb-2"
                    ></v-autocomplete>

                    <v-autocomplete
                        label="Operator"
                        :items="allowableConditionOperators"
                        item-title="name"
                        item-value="value"
                        v-model="condition.operator"
                        variant="outlined"
                        auto-select-first
                        hide-details
                        density="compact"
                        class="mb-2"
                    ></v-autocomplete>

                    <v-text-field
                        label="Expression"
                        v-model="condition.expression"
                        variant="outlined"
                        hide-details
                        density="compact"
                        @input="filterConditionExpression($event, branchIndex, condIndex)"
                    ></v-text-field>
                </v-card>
            </div>

            <v-btn variant="text" size="small" @click="addCondition(branchIndex)">
                <v-icon size="small">mdi-plus</v-icon> Add Condition
            </v-btn>
        </v-card>
    </v-list-item>

</v-list>
</template>

<script>
import allowableConditionOperators from '@/data/allowableConditionOperators.json';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import { updateNodeData, findNodePropValue, updateDecisionPointEdgeLabels } from '@/js/dataFlowFunctions';
import { validateInputField } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowDecisionPointProperties',
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            allowableConditionOperators,
            routingModeOptions: [
                { name: 'Route Entire Dataset', value: 'route' },
                { name: 'Split Rows', value: 'split' }
            ],
            requiredFields: ['alias', 'routingMode']
        };
    },
    methods: {
        saveNodeProperties() {
            const np = this.nodeProps;

            // Check required fields
            for (const rf of this.requiredFields) {
                if (!np[rf]) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', np.alias)) {
                return { success: false, err: `Output name "${np.alias}" already used for another node.` };
            }

            // Validate at least one branch exists
            if (!np.branches || np.branches.length === 0) {
                return { success: false, err: 'Must define at least one branch.' };
            }

            // Validate each branch
            for (let i = 0; i < np.branches.length; i++) {
                const branch = np.branches[i];

                if (!branch.conditions || branch.conditions.length === 0) {
                    return { success: false, err: `Branch ${i + 1} must have at least one condition.` };
                }

                for (const condition of branch.conditions) {
                    if (!condition.attribute || !condition.operator || !condition.expression) {
                        return { success: false, err: `All conditions in Branch ${i + 1} must be complete.` };
                    }
                }

                // Auto-generate label from conditions
                branch.label = this.getBranchConditionLabel(branch);
            }

            // Ensure default branch label is set
            np.defaultBranch = 'Default';

            // Save
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);

            // Update edge labels for outgoing edges from this decision-point node
            updateDecisionPointEdgeLabels(nodeId, np);

            return { success: true };
        },
        getBranchConditionLabel(branch) {
            if (!branch.conditions || branch.conditions.length === 0) return '';
            return branch.conditions
                .filter(c => c.attribute && c.operator)
                .map(c => {
                    const attr = c.attribute?.name || c.attribute?.attribute || '';
                    return `${attr} ${c.operator} ${c.expression || ''}`.trim();
                })
                .join(' AND ');
        },
        addBranch() {
            if (!this.nodeProps.branches) {
                this.nodeProps.branches = [];
            }
            this.nodeProps.branches.push({
                label: '',
                conditions: [{
                    attribute: null,
                    operator: null,
                    expression: ''
                }]
            });
        },
        removeBranch(index) {
            this.nodeProps.branches.splice(index, 1);
        },
        addCondition(branchIndex) {
            this.nodeProps.branches[branchIndex].conditions.push({
                attribute: null,
                operator: null,
                expression: ''
            });
        },
        removeCondition(branchIndex, condIndex) {
            this.nodeProps.branches[branchIndex].conditions.splice(condIndex, 1);
        },
        filterConditionExpression(event, branchIndex, condIndex) {
            const newValue = event.target.value;
            this.nodeProps.branches[branchIndex].conditions[condIndex].expression = validateInputField('expression', newValue);
        },
        initializeData() {
            setTimeout(() => {
                // Set default source name
                const nodeInputs = this.$store.getters.getSelectedNodeInputs;
                if (nodeInputs.length > 0) {
                    if (!this.nodeProps.sourceName || this.nodeProps.sourceName.id !== nodeInputs[0].value.id) {
                        this.nodeProps.sourceName = nodeInputs[0].value;
                        this.nodeProps.dataModelAttributes = [];
                    }
                } else {
                    this.nodeProps.sourceName = null;
                    this.nodeProps.dataModelAttributes = [];
                }

                // Derive data model attributes from execution results
                const sourceName = this.nodeProps.sourceName;
                if (sourceName && sourceName.id) {
                    const nodeInputs = this.$store.getters.getSelectedNodeInputs;
                    const hasSourceName = nodeInputs.some((x) => x.value.id === sourceName.id);

                    if (!hasSourceName) {
                        this.nodeProps.sourceName = null;
                        this.nodeProps.dataModelAttributes = [];
                    } else {
                        const dataModelAttributes = this.nodeProps.dataModelAttributes || [];
                        if (dataModelAttributes.length === 0) {
                            const sourceDataAttributes = this.$store.getters.getExecutionResultAttributes(sourceName);
                            this.nodeProps.dataModelAttributes = sourceDataAttributes;
                        }
                    }
                }

                // Initialize branches array if missing
                if (!this.nodeProps.branches) {
                    this.nodeProps.branches = [];
                }

                // Set default routing mode
                if (!this.nodeProps.routingMode) {
                    this.nodeProps.routingMode = 'route';
                }

                // Set default branch label
                if (!this.nodeProps.defaultBranch) {
                    this.nodeProps.defaultBranch = 'Default';
                }
            });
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
        dataModelAttributes() {
            return this.nodeProps.dataModelAttributes || [];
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
