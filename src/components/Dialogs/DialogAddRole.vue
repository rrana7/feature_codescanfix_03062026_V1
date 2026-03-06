<template>
    <v-dialog data-cy="add-role-dialog" v-model="isDialogOpen" max-width="600px" max-height="auto">
        <v-card>
            <v-card-title>Add Role</v-card-title>
            <v-card-text>
                <v-form >
                    <v-label class="mb-2">
                        Role Name <span class="mx-1 text-red">*</span>
                        <v-tooltip :text="fieldTooltips.roleName">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-text-field data-cy="role-name-input" class="margin-lft10" label="" v-model="roleName"
                        @input="filterInputField($event, 'roleName')" clearable></v-text-field>
                    <v-label class="mb-2">
                        Permissions <span class="mx-1 text-red">*</span>
                        <v-tooltip :text="fieldTooltips.permissions">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-row class="margin-lft10">
                        <v-col cols="6">
                            <v-checkbox data-cy="create-project-permission" v-model="entitlements.createProject" label="Create/Upload Project"></v-checkbox>
                        </v-col>
                        <v-col cols="6">
                            <v-checkbox data-cy="update-project-permission" v-model="entitlements.updateProject" label="Update Project"></v-checkbox>
                        </v-col>
                    </v-row>
                    <v-row class="margin-lft10">
                        <v-col cols="6">
                            <v-checkbox data-cy="delete-project-permission" v-model="entitlements.deleteProject" label="Delete Project"></v-checkbox>
                        </v-col>
                        <v-col cols="6">
                            <v-checkbox data-cy="download-project-permission" v-model="entitlements.downloadProject" label="Download Project"></v-checkbox>
                        </v-col>
                    </v-row>
                    <v-row class="margin-lft10">
                        <v-col cols="6">
                            <v-checkbox data-cy="generate-code-permission" v-model="entitlements.generateCode" label="Generate Code"></v-checkbox>
                        </v-col>
                        <v-col cols="6">
                            <v-checkbox data-cy="app-manager-permission" v-model="entitlements.isApplicationManager" label="Application Manager"></v-checkbox>
                        </v-col>
                    </v-row>
                </v-form>
                <v-alert v-if="showFormError" density="compact" type="error">{{ errorText }}</v-alert>
            </v-card-text>

            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDialog">Cancel</v-btn>
                <v-btn data-cy="save-role-button" variant="text" @click="saveRole">Save</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
<script>
import klcService from '@/klcService';
import { isValidString, isValidEmail } from '@/js/dataValidationFunctions.js';
import { validateInputField } from '@/js/dataValidationFunctions.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';

export default {
    name: 'AddRoleDialog',
    data() {
        return {
            isDialogOpen: false,
            showFormError: false,
            errorText: '',
            text: '',
            roleName: '',
            entitlements: {
                createProject: false,
                updateProject: false,
                downloadProject: false,
                deleteProject: false,
                generateCode: false,
                isApplicationManager: false
            }
        };
    },
    methods: {
        openAddRoleDialog() {
            this.isDialogOpen = true;
            this.showFormError = false;
            this.roleName = '';
            this.entitlements.createProject = false;
            this.entitlements.updateProject = false;
            this.entitlements.downloadProject = false;
            this.entitlements.deleteProject = false;
            this.entitlements.generateCode = false;
            this.entitlements.isApplicationManager = false;
        },
        closeDialog() {
            this.isDialogOpen = false;
            this.$emit('closeAddRoleDialog')
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
        },
        async saveRole() {
            this.showFormError = false;
            if (!isValidString(this.roleName)) {
                this.showFormError = true;
                this.errorText = 'Please enter role name.'
                return;
            }
            const result = await klcService.createRole(this.roleName, this.entitlements);
            if (result && result.success) {
                this.closeDialog();
            } else {
                this.showFormError = true;
                this.errorText = result.error;
            }
        }
    },
    computed: {
        fieldTooltips() {
            const tooltips = {};
            const fieldList = Object.keys(inputFieldValidation);
            for (const field of fieldList) {
                tooltips[field] = inputFieldValidation[field].tooltip;
            }
            return tooltips;
        }
    }
};
</script>
<style lang="scss" scoped>
.margin-lft10 {
    margin-left: 10px;
}

.form-container {
    height: 150px;
}
</style>