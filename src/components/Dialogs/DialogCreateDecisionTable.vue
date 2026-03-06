<template>
<v-dialog v-model="isDialogOpen" max-width="95%">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Create Decision Table Rules</span>
        </v-card-title>
        <v-card-subtitle class="mb-4">
            <span>Note: must add at least one rule with at least one action.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">
            <DecisionTable v-if="dataModelAttributes.length > 0" class="mb-4" :decisionTable="decisionTable" :dataModelAttributes="dataModelAttributes" :sourceName="sourceName" />

            <div v-if="dataModelAttributes.length == 0" class="border-sm pa-4">
                Execute the previous node to be able to create a new decision table.
            </div>

            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveDialog">
                Submit
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import DecisionTable from '@/components/DecisionTables/DecisionTable';

// Default decision table
const defaultDecisionTable = {
    name: '',
    conditions: [],
    actions: [],
    rules: [{
        name: '',
        conditions: [],
        actions: [],
        comments: ''
    }]
};

export default {
    name: 'DialogCreateDecisionTable',
    components: {
        DecisionTable
    },
    props: {
        nodeProps: Object
    },
    data() {
        return {
            isDialogOpen: false,
            decisionTable: {},
            dataModelAttributes: [],
            showValidationAlert: false,
            validationAlertText: ''
        };
    },
    methods: {
        openDialog() {
            this.initializeDecisionTable();
            this.showValidationAlert = false;
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            // 1. Name cannot be blank and is required
            if (!this.decisionTable.name || this.decisionTable.name.trim() === '') {
                this.validationAlertText = 'Decision table name is required.';
                this.showValidationAlert = true;
                return;
            }

            // 2. The top level actions array cannot be blank, and each item (object) in the array must have nonblank entity and attribute values
            if (this.decisionTable.actions.length === 0) {
                this.validationAlertText = 'At least one action is required.';
                this.showValidationAlert = true;
                return;
            }
            for (const action of this.decisionTable.actions) {
                if (!action.entity || !action.attribute || action.entity.trim() === '' || action.attribute.trim() === '') {
                    this.validationAlertText = 'Each action must have a nonblank entity and attribute.';
                    this.showValidationAlert = true;
                    return;
                }
            }

            // 3. If the top level conditions array has items, each item (object) in the array must have nonblank entity and attribute values
            for (const condition of this.decisionTable.conditions) {
                if (!condition.entity || !condition.attribute || condition.entity.trim() === '' || condition.attribute.trim() === '') {
                    this.validationAlertText = 'Each condition must have a nonblank entity and attribute.';
                    this.showValidationAlert = true;
                    return;
                }
            }

            // 4. At least one rule must be specified, i.e. rules array must be non blank
            if (this.decisionTable.rules.length === 0) {
                this.validationAlertText = 'At least one rule must be specified.';
                this.showValidationAlert = true;
                return;
            }

            // Validate each rule
            for (const rule of this.decisionTable.rules) {
                // 5. For each rule, name is required
                if (!rule.name || rule.name.trim() === '') {
                    this.validationAlertText = 'Rule name is required.';
                    this.showValidationAlert = true;
                    return;
                }

                // 6. For each rule, at least 1 action is required, and each item (object) in the array must have nonblank operator and value values
                if (rule.actions.length === 0) {
                    this.validationAlertText = 'At least one action is required for each rule.';
                    this.showValidationAlert = true;
                    return;
                }
                for (const action of rule.actions) {
                    if (!action.operator || !action.value || action.operator.trim() === '' || action.value.trim() === '') {
                        this.validationAlertText = 'Each rule action must have a nonblank operator and value.';
                        this.showValidationAlert = true;
                        return;
                    }
                }

                // 7. For each rule, if any conditions are specified, each item (object) in the array must have both operator and value blank or both nonblank
                for (const condition of rule.conditions) {
                    if (
                        (condition.operator && !condition.value) ||
                        (!condition.operator && condition.value) ||
                        (condition.operator && condition.value && (condition.operator.trim() === '' || condition.value.trim() === ''))
                    ) {
                        this.validationAlertText = 'Each rule condition must have both operator and value blank or both nonblank.';
                        this.showValidationAlert = true;
                        return;
                    }
                }
            }

            // If all checks passed, save decision table data
            this.isDialogOpen = false;
            this.nodeProps.decisionTable = this.decisionTable;
            this.nodeProps.dataModelAttributes = this.dataModelAttributes;
        },
        initializeDecisionTable() {
            // Initialize the decision table
            this.decisionTable = JSON.parse(JSON.stringify(this.nodeProps.decisionTable || defaultDecisionTable));

            // Initialize the data model
            this.dataModelAttributes = JSON.parse(JSON.stringify(this.nodeProps.dataModelAttributes || []));

            let sourceDataAttributes;
            const sourceName = this.nodeProps.sourceName;
            if (sourceName) {
                // Get source data column mapping
                sourceDataAttributes = this.$store.getters.getExecutionResultAttributes(sourceName);

            } else {
                sourceDataAttributes = [];
                this.decisionTable = null;
                this.dataModelAttributes = [];
            }

            // If new execution data available, use that
            if (sourceDataAttributes.length > 0) {
                this.dataModelAttributes = sourceDataAttributes;
            }
        }
    },
    computed: {
        sourceName() {
            return (this.nodeProps.sourceName || {}).alias || '';
        }
    }
}
</script>
