<template>
<v-card class="ma-2 pa-2 d-inline-block text-wrap text-body-2" variant="tonal" width="225" min-height="150" :subtitle="`Expression ${ index + 1 }`">
    <v-card-text class="overflow-auto" style="height: 90px;">{{ actionLabel }}</v-card-text>

    <template v-slot:append>
        <v-tooltip text="Edit Action">
            <template v-slot:activator="{ props: editCondTooltipProps }">
                <v-icon v-bind="editCondTooltipProps" @click="openEditExpressionDialog">mdi-pencil-outline</v-icon>
            </template>
        </v-tooltip>
        <v-tooltip text="Delete Action">
            <template v-slot:activator="{ props: deleteCondTooltipProps }">
                <v-icon v-bind="deleteCondTooltipProps" @click="openDeleteActionDialog">mdi-trash-can-outline</v-icon>
            </template>
        </v-tooltip>
    </template>

    <v-dialog v-model="editActionDialog" max-width="800px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h6">Edit Action Expression</span>
            </v-card-title>
            <v-card-text>
                <v-form>
                    <v-autocomplete label="Select an operator" :items="allowableActionOperators" item-title="name" item-value="value" v-model="newExpressionOperator" variant="outlined" auto-select-first></v-autocomplete>
                    <ExpressionEditor v-model="newExpressionText" :expressionProps="actionProps" :dataModelAttributes="dataModelAttributes"/>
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

    <v-dialog v-model="deleteActionDialog" max-width="500px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h6">Are you sure you want to delete?</span>
            </v-card-title>
            <v-card-text>
                <p class="text-body-2">Action {{ index + 1 }}</p>
                <p class="text-body-2">{{ actionLabel }}</p>
            </v-card-text>
            <v-card-text>
                <p class="text-body-2">Note: this will delete from Rule Group and all Rules</p>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDeleteActionDialog">
                    Cancel
                </v-btn>
                <v-btn variant="text" @click="confirmDeleteActionDialog">
                    Delete
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</v-card>
</template>

    
<script>
import allowableActionOperators from '@/data/allowableActionOperators.json';
import ExpressionEditor from '@/components/DecisionTables/ExpressionEditor';

export default {
    name: 'RuleAction',
    components: {
        ExpressionEditor
    },
    props: {
        index: Number,
        action: Object,
        ruleGroup: Object,
        dataModelAttributes: Array
    },
    data() {
        return {
            allowableActionOperators,
            newAction: null,
            editActionDialog: false,
            deleteActionDialog: false,
            newExpressionOperator: 'set to',
            newExpressionText: '',
        }
    },
    methods: {
        openEditExpressionDialog() {
            this.editActionDialog = true;
            if (this.isActionExpresionBlank()) {
                this.newExpressionOperator = 'set to';
                this.newExpressionText = '';
            } else {
                this.newExpressionOperator = this.action.operator;
                this.newExpressionText = this.action.value;
            }
        },
        closeEditExpressionDialog() {
            this.editActionDialog = false;
        },
        saveEditExpressionDialog() {
            this.editActionDialog = false;
            this.action.operator = this.newExpressionOperator;
            this.action.value = (this.newExpressionText || '').trim();
        },
        openDeleteActionDialog() {
            this.deleteActionDialog = true;
        },
        closeDeleteActionDialog() {
            this.deleteActionDialog = false;
        },
        confirmDeleteActionDialog() {
            this.deleteActionDialog = false;

            const ruleGroup = this.ruleGroup;
            ruleGroup.actions.splice(this.index, 1);
            for (const rule of ruleGroup.rules) {
                rule.actions.splice(this.index, 1);
            }
        },
        isActionExpresionBlank() {
            return !this.action || !this.action.operator || !this.action.value;
        }
    },
    computed: {
        actionLabel() {
            if (this.isActionExpresionBlank()) {
                return '-';
            } else {
                return `${ this.action.operator } ${ this.action.value }`;
            }
        },
        actionValue() {
            return `${this.action.value}`;
        },
        actionProps() {
            // Iterates through each rule in the Rule Group to add all actions in a Rule Group to flat array
            const allActions = this.ruleGroup.rules.flatMap(rule => rule.actions || []);
            
            return {
                label: this.actionLabel,
                value: this.actionValue,
                ruleGroup: this.ruleGroup,
                list: allActions,
                type: 'action'
            
            };
        }
    }
}
</script>
