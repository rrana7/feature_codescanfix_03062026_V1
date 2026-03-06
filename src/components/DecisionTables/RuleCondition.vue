<template>
<v-card class="ma-2 pa-2 d-inline-block text-wrap text-body-2" variant="tonal" width="225" min-height="150" :subtitle="`Expression ${ index + 1 }`">
    <v-card-text class="overflow-auto" style="height: 90px;">{{ conditionLabel }}</v-card-text>

    <template v-slot:append>
        <v-tooltip text="Edit Condition">
            <template v-slot:activator="{ props: editCondTooltipProps }">
                <v-icon v-bind="editCondTooltipProps" @click="openEditExpressionDialog">mdi-pencil-outline</v-icon>
            </template>
        </v-tooltip>
        <v-tooltip text="Delete Condition">
            <template v-slot:activator="{ props: deleteCondTooltipProps }">
                <v-icon v-bind="deleteCondTooltipProps" @click="openDeleteConditionDialog">mdi-trash-can-outline</v-icon>
            </template>
        </v-tooltip>
    </template>

    <v-dialog v-model="editConditionDialog" max-width="800px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h6">Edit Condition Expression</span>
            </v-card-title>
            <v-card-text>
                <v-form>
                    <v-autocomplete label="Select an operator" :items="allowableConditionOperators" item-title="name" item-value="value" v-model="newExpressionOperator" variant="outlined" auto-select-first clearable></v-autocomplete>
                    <ExpressionEditor v-model="newExpressionText" :expressionProps="conditionProps" :dataModelAttributes="dataModelAttributes"/>
                </v-form>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeEditExpressionDialog">
                    Cancel
                </v-btn>
                <v-btn variant="text" @click="saveEditExpressionDialog">
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <v-dialog v-model="deleteConditionDialog" max-width="500px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h6">Are you sure you want to delete?</span>
            </v-card-title>
            <v-card-text>
                <p class="text-body-2">Condition {{ index + 1 }}</p>
                <p class="text-body-2">{{ conditionLabel }}</p>
            </v-card-text>
            <v-card-text>
                <p class="text-body-2">Note: this will delete from Rule Group and all Rules</p>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDeleteConditionDialog">
                    Cancel
                </v-btn>
                <v-btn variant="text" @click="confirmDeleteConditionDialog">
                    Delete
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</v-card>
</template>

<script>
import allowableConditionOperators from '@/data/allowableConditionOperators.json';
import ExpressionEditor from '@/components/DecisionTables/ExpressionEditor';

export default {
    name: 'RuleGroupCondition',
    components: {
        ExpressionEditor
    },
    props: {
        index: Number,
        condition: Object,
        ruleGroup: Object,
        dataModelAttributes: Array
    },
    data() {
        return {
            allowableConditionOperators,
            newCondition: null,
            editConditionDialog: false,
            deleteConditionDialog: false,
            newExpressionOperator: null,
            newExpressionText: '',
        }
    },
    methods: {
        openEditExpressionDialog() {
            this.editConditionDialog = true;
            if (this.isConditionExpresionBlank()) {
                this.newExpressionOperator = null;
                this.newExpressionText = '';
            } else {
                this.newExpressionOperator = this.condition.operator;
                this.newExpressionText = this.condition.value;
            }
        },
        closeEditExpressionDialog() {
            this.editConditionDialog = false;
        },
        saveEditExpressionDialog() {
            this.editConditionDialog = false;
            this.condition.operator = this.newExpressionOperator;
            this.condition.value = (this.newExpressionText || '').trim();
        },
        openDeleteConditionDialog() {
            this.deleteConditionDialog = true;
        },
        closeDeleteConditionDialog() {
            this.deleteConditionDialog = false;
        },
        confirmDeleteConditionDialog() {
            this.deleteConditionDialog = false;

            const ruleGroup = this.ruleGroup;
            ruleGroup.conditions.splice(this.index, 1);
            for (const rule of ruleGroup.rules) {
                rule.conditions.splice(this.index, 1);
            }
        },
        isConditionExpresionBlank() {
            return !this.condition || !this.condition.operator || !this.condition.value;
        }
    },
    computed: {
        conditionLabel() {
            if (this.isConditionExpresionBlank()) {
                return '-';
            } else {
                return `${ this.condition.operator } ${ this.condition.value }`;
            }
        },
        conditionValue() {
            return `${this.condition.value}`;
        },
        conditionProps() {
            // Iterates through each rule in the Rule Group to add all conditions in a Rule Group to flat array
            const allConditions = this.ruleGroup.rules.flatMap(rule => rule.conditions || []);
            
            return {
                label: this.conditionLabel,
                value: this.conditionValue,
                ruleGroup: this.ruleGroup,
                list: allConditions,
                type: 'condition'
            }
        }
    }
}
</script>
