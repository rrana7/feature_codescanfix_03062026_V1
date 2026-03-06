<template>
    <v-dialog data-cy="add-user-dialog" v-model="isDialogOpen" max-width="600px" max-height="auto">
        <v-card>
            <v-card-title>Add User</v-card-title>
            <v-card-text>
                <v-form >
                    <v-label class="mb-2">
                        Username <span class="mx-1 text-red">*</span>
                        <v-tooltip :text="fieldTooltips.username">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-text-field name="username" class="margin-lft10" label="" v-model="username"
                        @input="filterInputField($event, 'username')" clearable></v-text-field>
                    <v-label class="mb-2">
                        Email <span class="mx-1 text-red">*</span>
                        <v-tooltip :text="fieldTooltips.email">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-text-field name="email" class="margin-lft10" label="" v-model="email"
                        @input="filterInputField($event, 'email')" clearable></v-text-field>
                </v-form>
                <v-alert v-if="showFormError" density="compact" type="error">{{ errorText }}</v-alert>
            </v-card-text>

            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDialog">Cancel</v-btn>
                <v-btn class="save-user-btn" variant="text" @click="saveUser">Save</v-btn>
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
    name: 'AddUserDialog',
    data() {
        return {
            isDialogOpen: false,
            showFormError: false,
            errorText: '',
            text: '',
            // users: {
                username: '',
                email: ''
            // }
        };
    },
    methods: {
        openAddUserDialog() {
            this.isDialogOpen = true;
            this.showFormError = false;
            this.username = '';
            this.email = '';
        },
        closeDialog() {
            this.isDialogOpen = false;
            this.$emit('closeAddEditDialog')
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
        },
        async saveUser() {
            this.showFormError = false;
            if (!isValidString(this.username)) {
                this.showFormError = true;
                this.errorText = 'Please enter required values.'
                return;
            }
            if (!isValidEmail(this.email)) {
                this.showFormError = true;
                this.errorText = 'Please Enter Valid Email.';
                return;
            }
            const result = await klcService.createUser(this.username, this.email);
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