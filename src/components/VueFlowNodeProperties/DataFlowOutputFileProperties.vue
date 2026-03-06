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
        <v-list-item-title class="mb-2">File Type <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.fileType" :items="allowableFileTypes" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'delimited'">
        <v-list-item-title class="mb-2">File Delimiter <span class="text-red">*</span></v-list-item-title>
        <v-text-field label="" v-model="nodeProps.fileDelimiter" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'xlsx'">
        <v-list-item-title class="mb-2">Sheet Name <span class="text-red">*</span>
            <v-tooltip text="Name of the Excel sheet to write to. Multiple output nodes can write to different sheets in the same workbook.">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field label="" v-model="nodeProps.excelSheetName" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">File Target <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.fileTarget" :items="allowableFileTargets" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'local'">
        <v-list-item-title class="mb-2">File Name <span class="text-red">*</span>
            <v-tooltip :text="fieldTooltips.fileName">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.fileName" variant="outlined" @input="filterTextField($event, 'fileName')" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <!-- AWS S3 Fields -->
    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">AWS Credentials (Optional)</v-list-item-title>
        <div class="flex-container">
            <v-select data-cy="select-credentials-output" label="" v-model="nodeProps.s3Credentials" :items="allowableCredentials" variant="outlined" hide-details density="comfortable" class="flex-item" clearable></v-select>
            <v-tooltip text="Edit selected AWS Credentials">
                <template v-slot:activator="{ props }">
                    <v-btn :disabled="!nodeProps.s3Credentials" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openAddCredentialsDialog('existing', 'aws', nodeProps.s3Credentials);">
                        <v-icon>mdi-pencil-outline</v-icon>
                    </v-btn>
                </template>
            </v-tooltip>
        </div>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">S3 Bucket Name <span class="text-red">*</span>
            <v-tooltip :text="fieldTooltips.s3BucketName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.s3BucketName" variant="outlined" @input="filterTextField($event, 's3BucketName')" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">S3 File Prefix
            <v-tooltip :text="fieldTooltips.s3FilePath">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.s3FilePath" @input="filterTextField($event, 's3FilePath')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">File Name
            <v-tooltip :text="fieldTooltips.fileName">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.fileName" variant="outlined" @input="filterTextField($event, 'fileName')" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">Partition Key
            <v-tooltip :text="fieldTooltips.partitionKey">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.partitionKey" @input="filterTextField($event, 'partitionKey')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">Secondary Partition Keys
            <v-tooltip :text="fieldTooltips.secondaryPartitionKeys">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.secondaryPartitionKeys" @input="filterTextField($event, 'secondaryPartitionKeys')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 's3'">
        <v-list-item-title class="mb-2">Cross Account Role ARN
            <v-tooltip :text="fieldTooltips.crossAccountRoleArn">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.crossAccountRoleArn" @input="filterTextField($event, 'crossAccountRoleArn')" placeholder="arn:aws:iam::123456789012:role/CrossAccountRole" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <!-- Azure ADLS Fields -->
    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'adls'">
        <v-list-item-title class="mb-2">Azure Credentials</v-list-item-title>
        <div class="flex-container">
            <v-select data-cy="select-credentials-output" label="" v-model="nodeProps.adlsCredentials" :items="allowableCredentials" variant="outlined" hide-details density="comfortable" class="flex-item" clearable></v-select>
            <v-tooltip text="Edit selected Azure Credentials">
                <template v-slot:activator="{ props }">
                    <v-btn :disabled="!nodeProps.adlsCredentials" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openAddCredentialsDialog('existing', 'azure', nodeProps.adlsCredentials);">
                        <v-icon>mdi-pencil-outline</v-icon>
                    </v-btn>
                </template>
            </v-tooltip>
        </div>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'adls'">
        <v-list-item-title class="mb-2">ADLS Container Name <span class="text-red">*</span>
            <v-tooltip :text="fieldTooltips.adlsContainer">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.adlsContainer" variant="outlined" @input="filterTextField($event, 'adlsContainer')" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'adls'">
        <v-list-item-title class="mb-2">ADLS File Path
            <v-tooltip :text="fieldTooltips.adlsFilePath">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.adlsFilePath" @input="filterTextField($event, 'adlsFilePath')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'adls'">
        <v-list-item-title class="mb-2">File Name
            <v-tooltip :text="fieldTooltips.fileName">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.fileName" variant="outlined" @input="filterTextField($event, 'fileName')" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'adls'">
        <v-list-item-title class="mb-2">Partition Key
            <v-tooltip :text="fieldTooltips.partitionKey">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.partitionKey" @input="filterTextField($event, 'partitionKey')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileTarget === 'adls'">
        <v-list-item-title class="mb-2">Secondary Partition Keys
            <v-tooltip :text="fieldTooltips.secondaryPartitionKeys">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.secondaryPartitionKeys" @input="filterTextField($event, 'secondaryPartitionKeys')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="shouldShowField('database')">
        <v-list-item-title class="mb-2">Database Name
            <v-tooltip text="Optional: Specify database name to reference Glue database">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.database" @input="filterTextField($event, 'database')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="shouldShowField('table')">
        <v-list-item-title class="mb-2">Table Name
            <v-tooltip text="Optional: Specify table name to reference table in Glue database">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.table" @input="filterTextField($event, 'table')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
    </v-list-item>

    <v-list-item class="pa-2 mb-2" v-if="shouldShowField('format')">
        <v-list-item-title class="mb-2">Format
            <v-tooltip text="Optional: Specify output format. If not provided, format will be determined from file type">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-text-field class="mb-2" label="" v-model="nodeProps.format" @input="filterTextField($event, 'format')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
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
<DialogAddCredentials 
    ref="addCredentialsDialog" 
    :nodeProps="nodeProps" 
    :credentialsProp="nodeProps.fileTarget === 'adls' ? 'adlsCredentials' : 's3Credentials'" 
/>
</template>

<script>
import DialogAddCredentials from '@/components/Dialogs/DialogAddCredentials';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import optionalFieldsMixin from '@/mixins/optionalFieldsMixin';

import klcService from '@/klcService';
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';

// Import select statement options
import allowableFileTypes from '@/data/allowableFileTypesOutput.json';
import { getAllowableFileSources } from '@/data/allowableFileSources.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowOutputFileProperties',
    mixins: [optionalFieldsMixin],
    components: {
        DialogAddCredentials,
        DataFlowCoreProperties
    },
    data() {
        return {
            allowableFileTypes,
            requiredFields: {
                "local": ["alias", "fileTarget", "fileType", "fileName"],
                "s3": ["alias", "fileTarget", "fileType", "s3BucketName"],
                "adls": ["alias", "fileTarget", "fileType", "adlsContainer"]
            }
        };
    },
    computed: {
        allowableFileTargets() {
            const storageProvider = this.$store.state.envParameters?.storageProvider || 'AWS';
            return getAllowableFileSources(storageProvider);
        },
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeFileTarget() {
            return this.nodeProps.fileTarget;
        },
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        nodeFileType() {
            return this.nodeProps.fileType;
        },
        nodeS3Credentials() {
            return this.nodeProps.s3Credentials;
        },
        nodeAdlsCredentials() {
            return this.nodeProps.adlsCredentials;
        },
        allowableCredentials() {
            // Return appropriate credentials based on file target
            const credType = this.nodeProps.fileTarget === 'adls' ? 'azure' : 'aws';
            const credentials = this.$store.getters.getCredentialsList(credType) || [];
            return [...credentials, { "title": "- Add New Credentials -", "value": "ADD_NEW_CREDENTIALS" }];
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        }
    },
    methods: {
        // Implement abstract methods from mixin
        getNodeType() {
            return 'output-file';
        },
        
        getValidFields() {
            return ['database', 'table', 'format'];
        },
        async saveNodeProperties() {
            const np = this.nodeProps;

            // Has file source type been provided?
            if (!np.fileTarget) {
                return { success: false, err: 'Must enter a value for all required fields.' };
            }

            // Lookup other required fields for source type
            const requiredFields = this.requiredFields[np.fileTarget] ? [...this.requiredFields[np.fileTarget]] : null;
            if (!requiredFields) {
                return { success: false, err: 'Issues while validating required fields.' };
            }

            // Add sheet name requirement for Excel files
            if (np.fileType === 'xlsx') {
                requiredFields.push('excelSheetName');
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
        async getCredentialsList() {
            const res = await klcService.getCredentialsList();
            if (res.success) {
                this.$store.commit('setCredentialsList', res.data);
            } else {
                this.validationAlertText = 'Backend error getting credentials data.';
                this.showValidationAlert = true;
            }
        },
        openAddCredentialsDialog(editMode, credentialsType, credentialsName) {
            const childComponent = this.$refs.addCredentialsDialog;
            if (childComponent && childComponent.openDialog) {
                // Set the correct credentials prop based on type before opening
                const credentialsProp = credentialsType === 'azure' ? 'adlsCredentials' : 's3Credentials';
                this.$refs.addCredentialsDialog.$props.credentialsProp = credentialsProp;
                childComponent.openDialog(editMode, credentialsType, credentialsName);
            }
        },
        initializeData() {
            setTimeout(() => {
                this.getCredentialsList();
                const nodeInputs = this.$store.getters.getSelectedNodeInputs;
                if (nodeInputs.length > 0) {
                    this.nodeProps.sourceName = nodeInputs[0].value;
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
    watch: {
        nodeId() {
            this.initializeData();
        },
        nodeFileType() {
            const np = this.nodeProps;
            if (np.fileType !== 'delimited') {
                np.fileDelimiter = null;
            }
            if (np.fileType !== 'xlsx') {
                np.excelSheetName = null;
            }
        },
        nodeFileTarget() {
            const np = this.nodeProps;
            switch (np.fileTarget) {
                case 'local': {
                    np.s3Credentials = null;
                    np.s3BucketName = null;
                    np.s3FilePath = null;
                    np.crossAccountRoleArn = null;
                    np.partitionKey = null;
                    np.secondaryPartitionKeys = null;
                    break;
                }
                case 's3': {
                    // fileName is now optional for S3, so don't clear it
                    break;
                }
            }           
        },
        nodeS3Credentials() {
            const s3Credentials = this.nodeProps.s3Credentials;
            if (s3Credentials === 'ADD_NEW_CREDENTIALS') {
                this.openAddCredentialsDialog('new', 'aws');
                this.nodeProps.s3Credentials = null;
            }
        },
        nodeAdlsCredentials() {
            const adlsCredentials = this.nodeProps.adlsCredentials;
            if (adlsCredentials === 'ADD_NEW_CREDENTIALS') {
                this.openAddCredentialsDialog('new', 'azure');
                this.nodeProps.adlsCredentials = null;
            }
        }
    },
    mounted() {
        this.initializeData();
    }
}
</script>

<style scoped>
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