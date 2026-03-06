<template>
<v-list>    
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2" key="1">
        <v-list-item-title class="mb-2">Source Name <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.sourceName" :items="nodeInputs" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Connection Type <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.client" :items="filteredConnectionTypes" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.client && nodeProps.client !== 'glue' && nodeProps.client !== 'synapse-serverless' && nodeProps.client !== 'fabric-lakehouse'">
        <v-list-item-title class="mb-2">Connection Name <span class="text-red">*</span></v-list-item-title>
        <div class="flex-container">
            <v-select data-cy="select-connection" label="" v-model="nodeProps.connection" :items="allowableConnections" variant="outlined" hide-details density="comfortable" class="flex-item"></v-select>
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

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.client === 'glue' || nodeProps.client === 'synapse-serverless' || nodeProps.client === 'fabric-lakehouse'">
        <v-list-item-title class="mb-2">
            <template v-if="nodeProps.client === 'fabric-lakehouse'">
                Lakehouse Name
                <v-tooltip text="Optional lakehouse name override (defaults to environment variable if not provided)">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </template>
            <template v-else>
                Database Name <span class="text-red">*</span>
            </template>
        </v-list-item-title>
        <v-text-field 
            label="" 
            v-model="nodeProps.database" 
            :placeholder="nodeProps.client === 'fabric-lakehouse' ? 'lh_lakehouse_name' : ''"
            variant="outlined" 
            hide-details 
            clearable
            density="comfortable"
        ></v-text-field>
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

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.client">
        <v-list-item-title class="mb-2">
            <template v-if="nodeProps.client === 'fabric-lakehouse'">
                Table Path <span class="text-red">*</span>
                <v-tooltip text="Folder path and table name (e.g., 'bronze/customers' or just 'customers')">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </template>
            <template v-else>
                Target Table Name <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.targetTable">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </template>
        </v-list-item-title>
        <v-text-field 
            label="" 
            v-model="nodeProps.targetTable" 
            :placeholder="nodeProps.client === 'fabric-lakehouse' ? 'bronze/customers' : ''" 
            variant="outlined" 
            hide-details 
            clearable 
            density="comfortable"
        ></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.client && nodeProps.client !== 'glue' && nodeProps.client !== 'synapse-serverless' && nodeProps.client !== 'fabric-lakehouse'">
        <v-list-item-title class="mb-0">Truncate Target Table</v-list-item-title>
        <v-checkbox label="" v-model="nodeProps.truncate" variant="outlined" compact hide-details density="comfortable"></v-checkbox>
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
        <v-text-field label="" v-model="nodeProps.dataBackbone" variant="outlined" @input="filterTextField($event, 'dataBackbone')" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>
</v-list>
<DialogAddDatabaseConnection ref="addConnectionDialog" :nodeProps="nodeProps" />
<DialogAddCredentials ref="addCredentialsDialog" :nodeProps="nodeProps" credentialsProp="credentials" />
</template>

<script>
import DialogAddDatabaseConnection from '@/components/Dialogs/DialogAddDatabaseConnection';
import DialogAddCredentials from '@/components/Dialogs/DialogAddCredentials';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';

import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';
import klcService from '@/klcService';

// Import select statement options
import allowableConnectionTypes from '@/data/allowableConnectionTypes.json';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowOutputDatabaseProperties',
    components: {
        DialogAddDatabaseConnection,
        DialogAddCredentials,
        DataFlowCoreProperties
    },
    data() {
        return {
            allowableConnectionTypes,
            textAreaDialog: false,
            sqliteDatabases: [],
            databaseType: 'existing',
            requiredFields: {
                "glue": ["alias", "sourceName", "client", "database", "targetTable"],
                "synapse-serverless": ["alias", "sourceName", "client", "endpoint", "database", "targetTable"],
                "fabric-lakehouse": ["alias", "sourceName", "client", "targetTable"],
                "pg": ["alias", "sourceName", "client", "connection", "targetTable"],
                "redshift": ["alias", "sourceName", "client", "connection", "targetTable"],
                "sqlite": ["alias", "sourceName", "client", "connection", "targetTable"]
            }
        };
    },
    methods: {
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
        initializeData() {
            setTimeout(() => {
                this.getConnectionsList();
                if (this.nodeInputs.length > 0) {
                    this.nodeProps.sourceName = this.nodeInputs[0].value;
                } else {
                    this.nodeProps.sourceName = null;
                } 
            }, 100);
        },
        filterOutputName(event) {
            const pattern = 'a-z0-9_';
            const newValue = event.target.value;
            this.nodeProps.alias = filterInputValue(newValue, pattern);
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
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
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        nodeConnection() {
            return this.nodeProps.connection;
        },
        allowableConnections() {
            const client = this.nodeProps.client;
            const connections = this.$store.getters.getCredentialsList(client) || [];
            return [...connections, { "title": "- Add New Connection -", "value": "ADD_NEW_CONNECTION" }];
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
        nodeId() {
            this.initializeData();
        },
        nodeConnection() {
            const client = this.nodeProps.client;
            const connection = this.nodeProps.connection;
            if (connection === 'ADD_NEW_CONNECTION') {
                this.openAddConnectionDialog('new', client);
                this.nodeProps.connection = null;
            }
        },
        'nodeProps.credentials'() {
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
        }
    },
    async mounted() {
        this.initializeData();
    }
}
</script>

<style lang="scss" scoped>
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
