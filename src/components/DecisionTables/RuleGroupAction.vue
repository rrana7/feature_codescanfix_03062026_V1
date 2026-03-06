<template>
<v-card class="ma-2 pa-2 d-inline-block text-wrap text-body-2" variant="tonal" width="225" height="150" :subtitle="`Action ${ index + 1 }`">
    <v-card-text> {{ actionLabel }}</v-card-text>

    <template v-slot:append>
        <v-tooltip text="Edit Action">
            <template v-slot:activator="{ props: editActionTooltipProps }">
                <v-icon v-bind="editActionTooltipProps" @click="openEditActionDialog">mdi-pencil-outline</v-icon>
            </template>
        </v-tooltip>
        <v-tooltip text="Delete Action">
            <template v-slot:activator="{ props: deleteActionTooltipProps }">
                <v-icon v-bind="deleteActionTooltipProps" @click="openDeleteActionDialog">mdi-trash-can-outline</v-icon>
            </template>
        </v-tooltip>
    </template>

    <v-dialog v-model="isEditDialogOpen" max-width="500px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h5">Edit Action</span>
            </v-card-title>
            <v-card-text>
                <v-form>
                    <label>New or Existing Attribute? <span class="text-red">*</span></label>
                    <v-radio-group class="mt-2 mb-6" v-model="newOrExisting" hide-details density="comfortable">
                        <v-radio label="New Attribute" value="new"></v-radio>
                        <v-radio label="Existing Attribute" value="existing"></v-radio>
                    </v-radio-group>

                    <div v-if="newOrExisting === 'new'">
                        <label>Entity Name <span class="text-red">*</span></label>
                        <v-text-field label="" class="mt-2 mb-6" v-model="newEntity" variant="outlined" hide-details density="comfortable"></v-text-field>

                        <label>Attribute Name <span class="text-red">*</span>
                            <v-tooltip :text="fieldTooltips.newAttribute">
                                <template v-slot:activator="{ props }">
                                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                                </template>
                            </v-tooltip>
                        </label>
                        <v-text-field label="" class="mt-2 mb-6" v-model="newAttribute" @input="filterInputField($event, 'newAttribute')" variant="outlined" hide-details density="comfortable" clearable></v-text-field>

                        <label>Data Type <span class="text-red">*</span></label>
                        <v-select label="" class="mt-2 mb-6" v-model="newDataType" :items="allowableDataTypes" variant="outlined" hide-details density="comfortable"></v-select>
                    </div>

                    <div v-if="newOrExisting === 'existing'">
                        <label>Select Existing Attribute <span class="text-red">*</span></label>
                        <v-autocomplete class="mt-2 mb-6" label="" :items="dataModelAttributes" item-title="name" item-value="value" v-model="existingAttribute" variant="outlined" auto-select-first hide-details density="comfortable"></v-autocomplete>
                    </div>
                </v-form>
                <v-alert v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeEditActionDialog">
                    Cancel
                </v-btn>
                <v-btn variant="text" @click="saveEditActionDialog">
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
                <p class="text-body-2">Action {{ index + 1 }}</p>
                <p class="text-body-2">{{ actionLabel }}</p>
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
import { validateInputField } from '@/js/dataValidationFunctions.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import allowableDataTypes from '@/data/allowableDataTypes.json';

export default {
    name: 'RuleGroupAction',
    props: {
        index: Number,
        action: Object,
        ruleGroup: Object,
        dataModelAttributes: Array,
        sourceName: String
    },
    data() {
        return {
            allowableDataTypes,
            newOrExisting: 'existing',
            newEntity: '',
            newAttribute: '',
            newDataType: '',
            existingAttribute: null,
            isEditDialogOpen: false,
            showValidationAlert: false,
            validationAlertText: '',
            isDeleteDialogOpen: false
        }
    },
    methods: {
        openEditActionDialog() {
            this.showValidationAlert = false;
            this.isEditDialogOpen = true;
            if (this.isActionBlank()) {
                this.newOrExisting = 'existing';
                this.newEntity = this.sourceName;
                this.newAttribute = '';
                this.newDataType = 'string';
                this.existingAttribute = null;
            } else {
                if (this.action.newAttribute) {
                    this.newOrExisting = 'new';
                    this.newEntity = this.action.entity;
                    this.newAttribute = this.action.attribute;
                    this.newDataType = this.action.dataType || 'string';
                    this.existingAttribute = null;
                } else {
                    this.newOrExisting = 'existing';
                    this.newEntity = this.sourceName;
                    this.newAttribute = '';
                    this.newDataType = 'string';
                    this.existingAttribute = {};
                    this.existingAttribute.entity = this.action.entity;
                    this.existingAttribute.attribute = this.action.attribute;
                }
            }
        },
        closeEditActionDialog() {
            this.isEditDialogOpen = false;
        },
        saveEditActionDialog() {
            if (this.newOrExisting === 'existing') {
                if (this.existingAttribute) {
                    this.action.entity = this.existingAttribute.entity;
                    this.action.attribute = this.existingAttribute.attribute;
                    this.isEditDialogOpen = false;
                } else {
                    this.validationAlertText = 'All form fields are required.';
                    this.showValidationAlert = true;
                }
            } else {
                const newEntity = (this.newEntity || '').trim();
                const newAttribute = (this.newAttribute || '').trim();
                const newDataType = (this.newDataType || '').trim();

                if (newEntity && newAttribute && newDataType) {
                    this.action.entity = newEntity;
                    this.action.attribute = newAttribute;
                    this.action.dataType = newDataType;
                    this.action.newAttribute = true;
                    this.isEditDialogOpen = false;
                } else {
                    this.validationAlertText = 'All form fields are required.';
                    this.showValidationAlert = true;
                }
            }
        },
        openDeleteActionDialog() {
            this.isDeleteDialogOpen = true;
        },
        closeDeleteActionDialog() {
            this.isDeleteDialogOpen = false;
        },
        confirmDeleteActionDialog() {
            this.isDeleteDialogOpen = false;

            const ruleGroup = this.ruleGroup;
            ruleGroup.actions.splice(this.index, 1);
            for (const rule of ruleGroup.rules) {
                rule.actions.splice(this.index, 1);
            }
        },
        isActionBlank() {
            return !this.action || !this.action.entity || !this.action.attribute;
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
        }
    },
    computed: {
        actionLabel() {
            if (this.isActionBlank()) {
                return '-';
            } else {
                return `[${ this.action.entity }.${ this.action.attribute }]`;
            }
        },
        fieldTooltips() {
            const tooltips = {};
            const fieldList = Object.keys(inputFieldValidation);
            for (const field of fieldList) {
                tooltips[field] = inputFieldValidation[field].tooltip;
            }
            return tooltips;
        }
    }
}
</script>
