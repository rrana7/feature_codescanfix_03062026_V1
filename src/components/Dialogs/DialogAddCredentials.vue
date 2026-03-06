<template>
    <v-dialog v-model="isDialogOpen" max-width="500px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h5" v-if="editMode === 'new'">Add New Credentials</span>
                <span class="text-h5" v-if="editMode === 'existing'">Edit Existing Credentials</span>
            </v-card-title>
            <v-card-subtitle>
                <span>All fields are required.</span>
            </v-card-subtitle>
            <v-card-text class="pt-6 pb-0">
                <v-form v-if="credentialsType === 'aws'">
                    <label>Credentials Name <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.credentialsName">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="credentials-name" label="" class="mt-2" v-model="credentialsName" :disabled="editMode === 'existing'"
                        @input="filterCredentialsName" variant="outlined" clearable></v-text-field>

                    <label>AWS Access Key <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.accessKeyId">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="accessKeyId" label="" class="mt-2 mb-6" v-model="accessKeyId"
                        :append-inner-icon="editMode === 'new' ? (showAccessKeyId ? 'mdi-eye' : 'mdi-eye-off') : ''"
                        :type="editMode === 'new' && showAccessKeyId ? 'text' : 'password'"
                        @click:append-inner="toggleAccessKeyIdVisibility" variant="outlined" hide-details
                        @input="filterInputField($event, 'accessKeyId')" clearable></v-text-field>

                    <label>AWS Secret <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.secretAccessKey">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="secretAccessKey" label="" class="mt-2 mb-6" v-model="secretAccessKey"
                        :append-inner-icon="editMode === 'new' ? (showSecretAccessKey ? 'mdi-eye' : 'mdi-eye-off') : ''"
                        :type="editMode === 'new' && showSecretAccessKey ? 'text' : 'password'"
                        @click:append-inner="toggleSecretAccessKeyVisibility" variant="outlined" hide-details
                        @input="filterInputField($event, 'secretAccessKey')" clearable></v-text-field>
                </v-form>
                <v-form v-if="credentialsType === 'azure'">
                    <label>Credentials Name <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.credentialsName">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="credentials-name" label="" class="mt-2" v-model="credentialsName" :disabled="editMode === 'existing'"
                        @input="filterCredentialsName" variant="outlined" clearable></v-text-field>

                    <label>Azure Storage Account Name <span class="text-red">*</span>
                        <v-tooltip text="The name of the Azure Storage Account (e.g., mystorageaccount)">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="storageAccountName" label="" class="mt-2 mb-6" v-model="storageAccountName"
                        variant="outlined" hide-details clearable></v-text-field>

                    <label>Azure Client ID <span class="text-red">*</span>
                        <v-tooltip text="The Client ID (Application ID) of the Azure Service Principal">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="clientId" label="" class="mt-2 mb-6" v-model="clientId"
                        variant="outlined" hide-details clearable></v-text-field>

                    <label>Azure Client Secret <span class="text-red">*</span>
                        <v-tooltip text="The Client Secret (password) of the Azure Service Principal">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="clientSecret" label="" class="mt-2 mb-6" v-model="clientSecret"
                        :append-inner-icon="editMode === 'new' ? (showClientSecret ? 'mdi-eye' : 'mdi-eye-off') : ''"
                        :type="editMode === 'new' && showClientSecret ? 'text' : 'password'"
                        @click:append-inner="toggleClientSecretVisibility" variant="outlined" hide-details clearable></v-text-field>

                    <label>Azure Tenant ID <span class="text-red">*</span>
                        <v-tooltip text="The Tenant ID (Directory ID) of your Azure Active Directory">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </label>
                    <v-text-field data-cy="tenantId" label="" class="mt-2 mb-6" v-model="tenantId"
                        variant="outlined" hide-details clearable></v-text-field>
                </v-form>
                <v-alert v-if="showValidationAlert" density="compact" :text="validationAlertText"
                    type="error"></v-alert>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDialog">
                    Cancel
                </v-btn>
                <v-btn data-cy="save-credentials-btn" variant="text" @click="saveDialog">
                    Submit
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
import klcService from '@/klcService';
import { filterInputValue, validateInputField } from '@/js/dataValidationFunctions.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';

export default {
    name: 'DialogAddCredentials',
    props: {
        nodeProps: Object,
        credentialsProp: String
    },
    data() {
        return {
            editMode: 'new',
            isDialogOpen: false,
            credentialsType: '',
            credentialsName: '',
            accessKeyId: '',
            secretAccessKey: null,
            storageAccountName: '',
            clientId: '',
            clientSecret: null,
            tenantId: '',
            showAccessKeyId: false,
            showSecretAccessKey: false,
            showClientSecret: false,
            showValidationAlert: false,
            validationAlertText: ''
        };
    },
    methods: {
        async openDialog(editMode, credentialsType, credentialsName = '') {
            this.editMode = editMode;
            this.credentialsType = credentialsType;

            if (editMode === 'existing') {
                this.credentialsName = credentialsName;

                // Fetch and load credentials data from server
                const res = await klcService.getCredentials(credentialsType, credentialsName) || {};
                if (res.success) {
                    const credentialsData = res.data;
                    if (credentialsType === 'aws') {
                        this.accessKeyId = credentialsData.accessKeyId;
                        this.secretAccessKey = credentialsData.secretAccessKey;
                    } else if (credentialsType === 'azure') {
                        this.storageAccountName = credentialsData.storageAccountName;
                        this.clientId = credentialsData.clientId;
                        this.clientSecret = credentialsData.clientSecret;
                        this.tenantId = credentialsData.tenantId;
                    }

                } else {
                    this.clearCredentialsDetails();
                    this.validationAlertText = 'Error fetching credentials information.';
                    this.showValidationAlert = true;
                }

            } else {
                this.credentialsName = '';
                this.clearCredentialsDetails();
            }

            this.showValidationAlert = false;
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            let credentialsData;
            let isValid = false;

            if (this.credentialsType === 'aws') {
                if (this.credentialsName && this.accessKeyId && this.secretAccessKey) {
                    credentialsData = { accessKeyId: this.accessKeyId, secretAccessKey: this.secretAccessKey };
                    isValid = true;
                }
            } else if (this.credentialsType === 'azure') {
                if (this.credentialsName && this.storageAccountName && this.clientId && this.clientSecret && this.tenantId) {
                    credentialsData = { storageAccountName: this.storageAccountName, clientId: this.clientId, clientSecret: this.clientSecret, tenantId: this.tenantId };
                    isValid = true;
                }
            }

            if (isValid) {
                let res;
                if (this.editMode === 'existing') {
                    res = await klcService.updateCredentials(this.credentialsType, this.credentialsName, credentialsData);
                } else {
                    res = await klcService.createCredentials(this.credentialsType, this.credentialsName, credentialsData);
                }

                if (res.success) {
                    await this.getCredentialsList();
                    this.nodeProps[this.credentialsProp] = res.data.name;
                    this.clearCredentialsDetails();
                    this.isDialogOpen = false;

                } else {
                    this.validationAlertText = 'Backend error creating credentials.';
                    this.showValidationAlert = true;
                }
            } else {
                this.validationAlertText = 'Must enter a value for all fields.';
                this.showValidationAlert = true;
            }
        },
        filterCredentialsName(event) {
            const pattern = 'a-zA-Z0-9_ ';
            const newValue = event.target.value;
            this.credentialsName = filterInputValue(newValue, pattern, false);
        },
        async getCredentialsList() {
            const res = await klcService.getCredentialsList();
            if (res.success) {
                this.$store.commit('setCredentialsList', res.data);
            } else {
                this.validationAlertText = 'Backend error getting credentials data.';
                this.showValidationAlert = true;
            }
        },
        toggleAccessKeyIdVisibility() {
            this.showAccessKeyId = !this.showAccessKeyId;
        },
        toggleSecretAccessKeyVisibility() {
            this.showSecretAccessKey = !this.showSecretAccessKey;
        },
        toggleClientSecretVisibility() {
            this.showClientSecret = !this.showClientSecret;
        },
        clearCredentialsDetails() {
            this.accessKeyId = '';
            this.secretAccessKey = null;
            this.storageAccountName = '';
            this.clientId = '';
            this.clientSecret = null;
            this.tenantId = '';
            this.showAccessKeyId = false;
            this.showSecretAccessKey = false;
            this.showClientSecret = false;
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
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
}
</script>
