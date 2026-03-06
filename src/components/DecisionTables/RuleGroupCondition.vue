<template>
<v-card class="ma-2 pa-2 d-inline-block text-wrap text-body-2" variant="tonal" width="225" height="150" :subtitle="`Condition ${ index + 1 }`">
    <v-card-text> {{ conditionLabel }}</v-card-text>
    
    <template v-slot:append>
        <v-tooltip text="Edit Condition">
            <template v-slot:activator="{ props: editCondTooltipProps }">
                <v-icon v-bind="editCondTooltipProps" @click="openEditConditionDialog">mdi-pencil-outline</v-icon>
            </template>
        </v-tooltip>
        <v-tooltip text="Delete Condition">
            <template v-slot:activator="{ props: deleteCondTooltipProps }">
                <v-icon v-bind="deleteCondTooltipProps" @click="openDeleteConditionDialog">mdi-trash-can-outline</v-icon>
            </template>
        </v-tooltip>
    </template>

    <v-dialog v-model="isEditDialogOpen" max-width="500px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h6">Edit Condition</span>
            </v-card-title>
            <v-card-text>
                <label>Select an Attribute <span class="text-red">*</span></label>
                <v-autocomplete class="mt-2 mb-6" label="" :items="dataModelAttributes" item-title="name" item-value="value" v-model="newCondition" variant="outlined" auto-select-first hide-details density="comfortable"></v-autocomplete>
                
                <v-alert v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeEditConditionDialog">
                    Cancel
                </v-btn>
                <v-btn variant="text" @click="saveEditConditionDialog">
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <v-dialog v-model="isDeleteDialogOpen" max-width="500px">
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
export default {
    name: 'RuleGroupCondition',
    props: {
        index: Number,
        condition: Object,
        ruleGroup: Object,
        dataModelAttributes: Array
    },
    data() {
        return {
            newCondition: null,
            isEditDialogOpen: false,
            isDeleteDialogOpen: false,
            showValidationAlert: false,
            validationAlertText: '',
        }
    },
    methods: {
        openEditConditionDialog() {
            this.showValidationAlert = false;
            this.isEditDialogOpen = true;
            if (this.isConditionBlank()) {
                this.newCondition = null;
            } else {
                this.newCondition = {};
                this.newCondition.entity = this.condition.entity;
                this.newCondition.attribute = this.condition.attribute;
            }
        },
        closeEditConditionDialog() {
            this.isEditDialogOpen = false;
        },
        saveEditConditionDialog() {
            if (this.newCondition) {
                this.isEditDialogOpen = false;
                this.condition.entity = this.newCondition.entity;
                this.condition.attribute = this.newCondition.attribute;
            } else {
                this.validationAlertText = 'Must select an attribute.';
                this.showValidationAlert = true;
            }
        },
        openDeleteConditionDialog() {
            this.isDeleteDialogOpen = true;
        },
        closeDeleteConditionDialog() {
            this.isDeleteDialogOpen = false;
        },
        confirmDeleteConditionDialog() {
            this.isDeleteDialogOpen = false;

            const ruleGroup = this.ruleGroup;
            ruleGroup.conditions.splice(this.index, 1);
            for (const rule of ruleGroup.rules) {
                rule.conditions.splice(this.index, 1);
            }
        },
        isConditionBlank() {
            return !this.condition || !this.condition.entity || !this.condition.attribute;
        }
    },
    computed: {
        conditionLabel() {
            if (this.isConditionBlank()) {
                return '-';
            } else {
                return `[${ this.condition.entity }.${ this.condition.attribute }]`;
            }
        }
    }
}
</script>
