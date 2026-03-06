<template>
    <v-list>
        <!-- Core Node Properties -->
        <DataFlowCoreProperties />
        
        <!-- Supplemental Node Properties -->
        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Connection Type <span class="text-red">*</span> </v-list-item-title>
            <v-select label="" v-model="nodeProps.client" :items="filteredConnectionTypes" variant="outlined"
                hide-details density="comfortable" clearable></v-select>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client && nodeProps.client !== 'glue' && nodeProps.client !== 'synapse-serverless' && nodeProps.client !== 'fabric-lakehouse'">
            <v-list-item-title class="mb-2">Connection Name <span class="text-red">*</span> </v-list-item-title>
            <div class="flex-container">
                <v-select label="" v-model="nodeProps.connection" :items="allowableConnections" variant="outlined" hide-details density="comfortable" class="flex-item"></v-select>
                <v-tooltip text="Edit selected Connection Name">
                    <template v-slot:activator="{ props }">
                        <v-btn :disabled="!nodeProps.connection" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openAddConnectionDialog('existing', nodeProps.client, nodeProps.connection);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'glue'">
            <v-list-item-title class="mb-2">AWS Credentials <!---<span class="text-red">*</span>--></v-list-item-title>
            <div class="flex-container">
                <v-select label="" v-model="nodeProps.credentials" :items="allowableCredentials" variant="outlined" hide-details density="comfortable" class="flex-item" clearable></v-select>
                <v-tooltip text="Edit selected AWS Credentials">
                    <template v-slot:activator="{ props }">
                        <v-btn :disabled="!nodeProps.credentials" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openAddCredentialsDialog('existing', 'aws', nodeProps.credentials);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'glue'">
            <v-list-item-title class="mb-2">Database Name <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.database" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'glue'">
            <v-list-item-title class="mb-2">Table Name <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.table" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'glue'">
            <v-list-item-title class="mb-2">Workgroup
                <v-tooltip :text="fieldTooltips.workgroup">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.workgroup" @input="filterTextField($event, 'workgroup')" placeholder="primary" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'glue'">
            <v-list-item-title class="mb-2">Cross Account Role ARN
                <v-tooltip text="Optional ARN of IAM role in another AWS account to assume for cross-account access">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.crossAccountRoleArn" @input="filterTextField($event, 'crossAccountRoleArn')" placeholder="arn:aws:iam::123456789012:role/CrossAccountRole" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'synapse-serverless'">
            <v-list-item-title class="mb-2">Azure Credentials <!---<span class="text-red">*</span>--></v-list-item-title>
            <div class="flex-container">
                <v-select label="" v-model="nodeProps.credentials" :items="allowableCredentials" variant="outlined" hide-details density="comfortable" class="flex-item" clearable></v-select>
                <v-tooltip text="Edit selected Azure Credentials">
                    <template v-slot:activator="{ props }">
                        <v-btn :disabled="!nodeProps.credentials" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openAddCredentialsDialog('existing', 'azure', nodeProps.credentials);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'synapse-serverless'">
            <v-list-item-title class="mb-2">Serverless SQL Endpoint <span class="text-red">*</span>
                <v-tooltip text="Azure Synapse workspace serverless SQL endpoint (e.g., myworkspace-ondemand.sql.azuresynapse.net)">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.endpoint" placeholder="myworkspace-ondemand.sql.azuresynapse.net" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'synapse-serverless'">
            <v-list-item-title class="mb-2">Database Name <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.database" placeholder="default" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'synapse-serverless'">
            <v-list-item-title class="mb-2">Table Name
                <v-tooltip text="Optional. If provided without Query Text, auto-generates: SELECT TOP n * FROM table_name">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.table" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'fabric-lakehouse'">
            <v-list-item-title class="mb-2">Azure Credentials <!---<span class="text-red">*</span>--></v-list-item-title>
            <div class="flex-container">
                <v-select label="" v-model="nodeProps.credentials" :items="allowableCredentials" variant="outlined" hide-details density="comfortable" class="flex-item" clearable></v-select>
                <v-tooltip text="Edit selected Azure Credentials">
                    <template v-slot:activator="{ props }">
                        <v-btn :disabled="!nodeProps.credentials" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openAddCredentialsDialog('existing', 'azure', nodeProps.credentials);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'fabric-lakehouse'">
            <v-list-item-title class="mb-2">Fabric Lakehouse SQL Endpoint
                <v-tooltip text="Azure Fabric Lakehouse SQL endpoint (e.g., workspace-id.datawarehouse.fabric.microsoft.com). If not provided, uses AZURE_FABRIC_ENDPOINT environment variable.">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.endpoint" placeholder="workspace-id.datawarehouse.fabric.microsoft.com" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'fabric-lakehouse'">
            <v-list-item-title class="mb-2">Database Name
                <v-tooltip text="Database name. If not provided, uses AZURE_FABRIC_DATABASE environment variable.">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.database" placeholder="default" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'fabric-lakehouse'">
            <v-list-item-title class="mb-2">Table Name
                <v-tooltip text="Optional. If provided without Query Text, auto-generates: SELECT TOP n * FROM table_name">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.table" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Query Text<span class="text-red" v-if="nodeProps.client === 'glue'"> *</span>
                <v-tooltip :text="nodeProps.client === 'glue' ? 'SQL query to execute (required for AWS Glue).' : 'SQL query to execute. If not provided, must specify Table Name to auto-generate a basic SELECT query.'">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>

            <div style="position: relative;">
                <!-- Regular v-textarea -->
                <v-textarea label="" v-model="nodeProps.queryText" @input="filterTextField($event, 'queryText')" :rows="5" variant="outlined" hide-details no-resize clearable />

                <!-- Button to open Dialog, positioned at the bottom right of the textarea -->
                <v-btn icon @click="openSqlQueryEditDialog" class="btn-expand-textarea" variant="text">
                    <v-icon>mdi-arrow-expand-all</v-icon>
                </v-btn>

                <!-- Dialog with expanded v-textarea -->
                <DialogSQLQueryEditor ref="sqlQueryEditDialog" :nodeProps="nodeProps" />
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Row Limit
                <v-tooltip text="Optional limit on number of rows to return. If not specified, all rows are returned.">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.rowLimit" @input="filterTextField($event, 'rowLimit')" placeholder="e.g., 100" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="shouldShowField('cacheDF')">
            <v-list-item-title class="mb-2">Cache DataFrame
                <v-tooltip text="Cache the data frame in memory for faster subsequent access">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-checkbox v-model="nodeProps.cacheDF" label="Enable DataFrame Caching" hide-details density="comfortable"></v-checkbox>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="shouldShowField('srcNumberOfRepartitions')">
            <v-list-item-title class="mb-2">Source Number of Repartitions
                <v-tooltip :text="fieldTooltips.srcNumberOfRepartitions">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.srcNumberOfRepartitions" @input="filterTextField($event, 'srcNumberOfRepartitions')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-divider class="my-6"></v-divider>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Data Backbone
                <v-tooltip :text="fieldTooltips.dataBackbone">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.dataBackbone" variant="outlined" @input="filterTextField($event, 'dataBackbone')" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>
    </v-list>
    <DialogAddDatabaseConnection ref="addConnectionDialog" :nodeProps="nodeProps" />
    <DialogAddCredentials ref="addCredentialsDialog" :nodeProps="nodeProps" credentialsProp="credentials" />
</template>

<script>
import DialogAddDatabaseConnection from '@/components/Dialogs/DialogAddDatabaseConnection';
import DialogAddCredentials from '@/components/Dialogs/DialogAddCredentials';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import optionalFieldsMixin from '@/mixins/optionalFieldsMixin';

import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';
import klcService from '@/klcService';

// Import select statement options
import allowableConnectionTypes from '@/data/allowableConnectionTypes.json';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';
import DialogSQLQueryEditor from '@/components/Dialogs/DialogSQLQueryEditor';

export default {
    name: 'DataFlowInputDatabaseProperties',
    mixins: [optionalFieldsMixin],
    components: {
        DialogAddDatabaseConnection,
        DialogAddCredentials,
        DataFlowCoreProperties,
        DialogSQLQueryEditor
    },
    data() {
        return {
            allowableConnectionTypes,
            allowableCacheDFOptions: [
                { title: "None", value: null },
                { title: "Yes", value: true },
                { title: "No", value: false }
            ],
            requiredFields: {
                "glue": ["alias", "client", "database", "table"],
                "synapse-serverless": ["alias", "client"],
                "fabric-lakehouse": ["alias", "client"],
                "pg": ["alias", "client", "connection"],
                "redshift": ["alias", "client", "connection"],
                "sqlite": ["alias", "client", "connection"]
            }
        };
    },
    methods: {
        // Implement abstract methods from mixin
        getNodeType() {
            return 'input-database';
        },
        
        getValidFields() {
            return ['cacheDF', 'srcNumberOfRepartitions'];
        },
        saveNodeProperties() {
            const np = this.nodeProps;

            // Has file source type been provided?
            if (!np.client) {
                return { success: false, err: 'Must enter a value for all required fields.' };
            }

            // Lookup other required fields for source type
            const requiredFields = this.requiredFields[np.client];
            if (!requiredFields) {
                return { success: false, err: 'Issues while validating required fields.' };
            }

            // Validate other required fields
            for (const rf of requiredFields) {
                if (!np[rf]) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Validate that either Query Text or Table Name is provided (except for Glue which always needs Query Text)
            if (np.client !== 'glue' && !np.queryText && !np.table) {
                return { success: false, err: 'Must provide either Query Text or Table Name.' };
            }
            
            // Glue requires Query Text
            if (np.client === 'glue' && !np.queryText) {
                return { success: false, err: 'Query Text is required for AWS Glue.' };
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', np.alias)) {
                return { success: false, err: `Output name "${ np.alias }" already used for another node.` };
            }

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);

            return { success: true };
        },
        async getConnectionsList() {
            const res = await klcService.getCredentialsList();
            if (res.success) {
                this.$store.commit('setCredentialsList', res.data);
            } else {
                this.validationAlertText = 'Backend error getting database connections data.';
                this.showValidationAlert = true;
            }
        },
        openAddConnectionDialog(editMode, client, connection) {
            const childComponent = this.$refs.addConnectionDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog(editMode, client, connection);
            }
        },
        openAddCredentialsDialog(editMode, credentialsType, credentialsName) {
            const childComponent = this.$refs.addCredentialsDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog(editMode, credentialsType, credentialsName);
            }
        },
        filterOutputName(event) {
            const pattern = 'a-z0-9_';
            const newValue = event.target.value;
            this.nodeProps.alias = filterInputValue(newValue, pattern);
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        },
        openSqlQueryEditDialog() {
            const childComponent = this.$refs.sqlQueryEditDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        }
    },
    computed: {
        filteredConnectionTypes() {
            const storageProvider = this.$store.state.envParameters?.storageProvider || 'AWS';
            return this.allowableConnectionTypes.filter(type => {
                return type.provider === 'ALL' || type.provider === storageProvider;
            });
        },
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeConnection() {
            return this.nodeProps.connection;
        },
        nodeCredentials() {
            return this.nodeProps.credentials;
        },
        allowableConnections() {
            const client = this.nodeProps.client;
            if (client) {
                const connections = this.$store.getters.getCredentialsList(client) || [];
                return [...connections, { "title": "- Add New Connection -", "value": "ADD_NEW_CONNECTION" }];
            } else {
                return [];
            }
        },
        allowableCredentials() {
            let credType = 'aws';
            if (this.nodeProps.client === 'synapse-serverless' || this.nodeProps.client === 'fabric-lakehouse') {
                credType = 'azure';
            } else if (this.nodeProps.client === 'glue') {
                credType = 'aws';
            }
            const credentials = this.$store.getters.getCredentialsList(credType) || [];
            return [...credentials, { "title": "- Add New Credentials -", "value": "ADD_NEW_CREDENTIALS" }];
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        }
    },
    watch: {
        nodeConnection() {
            const client = this.nodeProps.client;
            const connection = this.nodeProps.connection;
            if (connection === 'ADD_NEW_CONNECTION') {
                this.openAddConnectionDialog('new', client);
                this.nodeProps.connection = null;
            }
        },
        nodeCredentials() {
            const credentials = this.nodeProps.credentials;
            if (credentials === 'ADD_NEW_CREDENTIALS') {
                let credType = 'aws';
                if (this.nodeProps.client === 'synapse-serverless' || this.nodeProps.client === 'fabric-lakehouse') {
                    credType = 'azure';
                } else if (this.nodeProps.client === 'glue') {
                    credType = 'aws';
                }
                this.openAddCredentialsDialog('new', credType);
                this.nodeProps.credentials = null;
            }
        },
        'nodeProps.client'() {
            const np = this.nodeProps;
            // Clear cross account role ARN when client type changes
            if (np.client !== 'glue' && np.client !== 'synapse-serverless') {
                np.crossAccountRoleArn = null;
            }
            // Clear endpoint when client type changes
            if (np.client !== 'synapse-serverless' && np.client !== 'fabric-lakehouse') {
                np.endpoint = null;
            }
        }
    },
    async mounted() {
        this.getConnectionsList();
    }
}
</script>

<style lang="scss" scoped>
.btn-expand-textarea {
    position: absolute;
    bottom: 5px;
    right: 5px;
    z-index: 1;
    font-size: 12px;
    width: 40px;
    height: 40px;
}

.flex-container {
    width: 100%;
    display: inline-flex;
    align-items: center;
}

.flex-item {
    margin: 0;
}

.shrink-btn {
    width: auto;
    padding: 0 12px;
    min-width: 40px; 
}
</style>
