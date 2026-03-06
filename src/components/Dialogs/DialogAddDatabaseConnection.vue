<template>
<v-dialog v-model="isDialogOpen" max-width="500px">
    <v-card class="pa-2">
        <v-card-title>
            <span class="text-h5" v-if="editMode === 'new'">Add New Connection</span>
            <span class="text-h5" v-if="editMode === 'existing'">Edit Existing Connection</span>
        </v-card-title>
        <v-card-subtitle>
            <span>All fields are required.</span>
        </v-card-subtitle>
        <v-card-text>
            <v-list>
                <v-list-item class="pa-2 mb-2">
                    <v-list-item-title class="mb-2">Connection Name <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.connectionName">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-list-item-title>
                    <v-text-field data-cy="connection-name" label="" v-model="connectionName" :disabled="editMode === 'existing'" @input="filterConnectionName" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'sqlite3'">
                    <v-list-item-title class="mb-2">Database Name <span class="text-red">*</span></v-list-item-title>
                    <v-combobox data-cy="database-name" label="" v-model="filename" v-model:search="filenameSearch" :hide-no-data="false" :items="sqliteDatabases" variant="outlined" hide-details clearable density="comfortable">
                        <template v-slot:no-data>
                            <v-list-item v-if="filenameSearch">
                                <v-list-item-title>
                                    Press <kbd>enter</kbd> to add SQLite database "<strong>{{ filenameSearch }}</strong>"
                                </v-list-item-title>
                            </v-list-item>
                            <v-list-item v-if="!filenameSearch">
                                <v-list-item-title>
                                    Type to add a new SQLite database
                                </v-list-item-title>
                            </v-list-item>
                        </template>
                    </v-combobox>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'pg' || client == 'redshift'">
                    <v-list-item-title class="mb-2">Host <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.host">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-list-item-title>
                    <v-text-field label="" v-model="host" variant="outlined" hide-details @input="filterInputField($event, 'host')" clearable density="comfortable"></v-text-field>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'pg' || client == 'redshift'">
                    <v-list-item-title class="mb-2">Port <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.port">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-list-item-title>
                    <v-text-field label="" v-model="port" variant="outlined" hide-details @input="filterInputField($event, 'port')" clearable density="comfortable"></v-text-field>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'pg' || client == 'redshift'">
                    <v-list-item-title class="mb-2">Database <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.database">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-list-item-title>
                    <v-text-field label="" v-model="database" variant="outlined" @input="filterInputField($event, 'database')" hide-details clearable density="comfortable"></v-text-field>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'pg' || client == 'redshift'">
                    <v-list-item-title class="mb-2">Username <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.user">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-list-item-title>
                    <v-text-field label="" v-model="user" variant="outlined" @input="filterInputField($event, 'user')" hide-details clearable density="comfortable"></v-text-field>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'pg' || client == 'redshift'">
                    <v-list-item-title class="mb-2">Password <span class="text-red">*</span>
                        <v-tooltip :text="fieldTooltips.password">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-list-item-title>
                    <v-text-field label="" v-model="password" :append-inner-icon="editMode === 'new' ? (showPassword ? 'mdi-eye' : 'mdi-eye-off') : ''" :type="editMode === 'new' && showPassword ? 'text' : 'password'" @click:append-inner="togglePasswordVisibility" variant="outlined" @input="filterInputField($event, 'password')" hide-details clearable density="comfortable"></v-text-field>
                </v-list-item>

                <v-list-item class="pa-2 mb-2" v-if="client == 'pg' || client == 'redshift'">
                    <v-list-item-title class="mb-2">Use SSL</v-list-item-title>
                    <v-checkbox label="" v-model="ssl" variant="outlined" compact hide-details density="comfortable"></v-checkbox>
                </v-list-item>
            </v-list>
            <v-alert v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn data-cy="save-db-btn" variant="text" @click="saveDialog">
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
    name: 'DialogAddDatabaseConnection',
    props: {
        nodeProps: Object
    },
    data() {
        return {
            editMode: 'new',
            isDialogOpen: false,
            sqliteDatabases: [],
            client: '',
            connectionName: '',
            filename: '',
            host: '',
            user: '',
            password: null,
            database: '',
            port: '',
            ssl: false,
            filenameSearch: '',
            showPassword: false,
            showValidationAlert: false,
            validationAlertText: '',
            requiredFields: {
                'sqlite3': ['filename'],
                'pg': ['host', 'port', 'database', 'user', 'password', 'ssl'],
                'redshift': ['host', 'port', 'database', 'user', 'password', 'ssl']
            }
        };
    },
    methods: {
        async openDialog(editMode, client, connectionName = '') {
            this.editMode = editMode;
            this.client = client;
            
            // Get SQLite database list if required
            if (client === 'sqlite3') {
                const res = await klcService.getSQLiteDatabases();
                if (res.success) {
                    this.sqliteDatabases = res.data;
                } else {
                    this.sqliteDatabases = [];
                }
            }

            // Set connection name if editing
            if (editMode === 'existing') {
                this.connectionName = connectionName;

                // Fetch and load connection data from server
                const res = await klcService.getCredentials(client, connectionName) || {};
                if (res.success) {
                    const connectionData = res.data;
                    this.filename = connectionData.filename;
                    this.host = connectionData.host;
                    this.port = connectionData.port;
                    this.database = connectionData.database;
                    this.user = connectionData.user;
                    this.password = connectionData.password;
                    this.ssl = connectionData.ssl;
                } else {
                    this.clearConnectionDetails();
                    this.validationAlertText = 'Error fetching connection information.';
                    this.showValidationAlert = true;
                }
                
            } else {
                this.connectionName = '';
                this.clearConnectionDetails();

                // Set defaults depending on client type
                switch (client) {
                    case 'pg': {
                        this.host = 'localhost';
                        this.port = '5432';
                        this.database = 'postgres';
                        this.user = 'postgres';
                        break;
                    } 
                    case 'redshift': {
                        this.host = 'localhost';
                        this.port = '5439';
                        this.database = 'dev';
                        this.user = 'awsuser';
                        break;
                    }
                }
            }

            // Clear validation alerts and open dialog
            this.showValidationAlert = false;
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            // Are client and connection name provided?
            if (!this.client || !this.connectionName) {
                this.validationAlertText = 'Must enter a value for all fields.';
                this.showValidationAlert = true;
                return;
            }

            // Lookup other required fields for connection type
            const requiredFields = this.requiredFields[this.client];
            if (!requiredFields) {
                this.validationAlertText = 'Issues while validating required fields.';
                this.showValidationAlert = true;
                return;
            }

            // Validate other required fields
            const connectionData = {};
            for (const fieldName of requiredFields) {
                const fieldValue = this[fieldName];
                if (fieldValue !== '' && fieldValue !== null) {
                    connectionData[fieldName] = fieldValue;
                } else {
                    this.validationAlertText = 'Must enter a value for all fields.';
                    this.showValidationAlert = true;
                    return;
                }
            }

            let res;
            if (this.editMode === 'existing') {
                res = await klcService.updateCredentials(this.client, this.connectionName, connectionData);
            } else {
                res = await klcService.createCredentials(this.client, this.connectionName, connectionData);
            }

            if (res.success) {
                await this.getConnectionsList();
                this.nodeProps.connection = res.data.name;
                this.clearConnectionDetails();
                this.isDialogOpen = false;

            } else {
                this.validationAlertText = 'Backend error creating connection.';
                this.showValidationAlert = true;
            }
        },
        clearConnectionDetails() {
            this.filename = '';
            this.host = '';
            this.user = '';
            this.password = null;
            this.database = '';
            this.port = '';
            this.ssl = false;
            this.showPassword = false;
        },
        filterConnectionName(event) {
            const pattern = 'a-zA-Z0-9\-_ ';
            const newValue = event.target.value;
            this.connectionName = filterInputValue(newValue, pattern, false);
        },
        togglePasswordVisibility() {
            this.showPassword = !this.showPassword;
        },
        async getConnectionsList() {
            const res = await klcService.getCredentialsList();
            if (res.success) {
                this.$store.commit('setCredentialsList', res.data);
            } else {
                this.validationAlertText = 'Backend error getting connection data.';
                this.showValidationAlert = true;
            }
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
