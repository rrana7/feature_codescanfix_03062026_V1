<template>
    <v-list>
        <!-- Core Node Properties -->
        <DataFlowCoreProperties />
        
        <!-- Supplemental Node Properties -->
        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">File Type <span class="text-red">*</span></v-list-item-title>
            <v-select data-cy="fileType-select" label="" v-model="nodeProps.fileType" :items="allowableFileTypes" variant="outlined" hide-details
                density="comfortable"></v-select>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'delimited'">
            <v-list-item-title class="mb-2">File Delimiter <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.fileDelimiter" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'csv' || nodeProps.fileType === 'delimited'">
            <v-list-item-title class="mb-0">Does file have headers? <span class="text-red">*</span></v-list-item-title>
            <v-radio-group v-model="nodeProps.fileHasHeaders" hide-details density="comfortable">
                <v-radio label="Yes" value="yes"></v-radio>
                <v-radio label="No" value="no"></v-radio>
            </v-radio-group>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'docx' || nodeProps.fileType === 'pdf'">
            <v-list-item-title class="mb-0">Does the table have headers? <span class="text-red">*</span></v-list-item-title>
            <v-radio-group v-model="nodeProps.fileHasHeaders" hide-details density="comfortable">
                <v-radio label="Yes" value="yes"></v-radio>
                <v-radio label="No" value="no"></v-radio>
            </v-radio-group>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'xlsx'">
            <v-list-item-title class="mb-2">Sheet Name <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.excelSheetName" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'xlsm'">
            <v-list-item-title class="mb-2">Sheet Name <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.excelSheetName" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileType === 'docx' || nodeProps.fileType === 'pdf'">
            <v-list-item-title class="mb-2">Table Index <span class="text-red">*</span>
                <v-tooltip text="Zero-based index of the table to extract (0 = first table, 1 = second table, etc.)">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.documentTableIndex" variant="outlined" hide-details clearable 
                density="comfortable" type="number" min="0"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">File Source <span class="text-red">*</span></v-list-item-title>
            <v-select label="" v-model="nodeProps.fileSource" :items="allowableFileSources" variant="outlined"
                hide-details density="comfortable"></v-select>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 'local'">
            <v-list-item-title class="mb-2">File Name <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.fileName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.fileName" @click="triggerFileInput()"
                placeholder="Upload File" prepend-inner-icon="mdi-paperclip" variant="outlined" readonly hide-details
                clearable density="comfortable"></v-text-field>

            <!-- Hidden file input -->
            <input data-cy="inputFileUpload" type="file" ref="fileInput" style="display: none" @change="handleUploadedFile" />
        </v-list-item>

        <!-- AWS S3 Fields -->
        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 's3'">
            <v-list-item-title class="mb-2">AWS Credentials (Optional)</v-list-item-title>
            <div class="flex-container">
                <v-select data-cy="select-credentials" label="" v-model="nodeProps.s3Credentials" :items="allowableCredentials" variant="outlined"
                    hide-details density="comfortable" class="flex-item" clearable></v-select>
                <v-tooltip text="Edit selected AWS Credentials">
                    <template v-slot:activator="{ props }">
                        <v-btn data-cy="add-credentials-btn" :disabled="!nodeProps.s3Credentials" v-bind="props" class="flex-item shrink-btn"
                            variant="plain"
                            @click="this.openAddCredentialsDialog('existing', 'aws', nodeProps.s3Credentials);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 's3'">
            <v-list-item-title class="mb-2">S3 Bucket Name <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.s3BucketName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.s3BucketName" @input="filterTextField($event, 's3BucketName')" variant="outlined" hide-details
                clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 's3'">
            <v-list-item-title class="mb-2">S3 File Path <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.s3FilePath">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.s3FilePath" @input="filterTextField($event, 's3FilePath')" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 's3'">
            <v-list-item-title class="mb-2">Cross Account Role ARN
                <v-tooltip text="Optional ARN of IAM role in another AWS account to assume for cross-account access">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.crossAccountRoleArn" @input="filterTextField($event, 'crossAccountRoleArn')" placeholder="arn:aws:iam::123456789012:role/CrossAccountRole" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <!-- Azure ADLS Fields -->
        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 'adls'">
            <v-list-item-title class="mb-2">Azure Credentials</v-list-item-title>
            <div class="flex-container">
                <v-select data-cy="select-credentials" label="" v-model="nodeProps.adlsCredentials" :items="allowableCredentials" variant="outlined"
                    hide-details density="comfortable" class="flex-item" clearable></v-select>
                <v-tooltip text="Edit selected Azure Credentials">
                    <template v-slot:activator="{ props }">
                        <v-btn data-cy="add-credentials-btn" :disabled="!nodeProps.adlsCredentials" v-bind="props" class="flex-item shrink-btn"
                            variant="plain"
                            @click="this.openAddCredentialsDialog('existing', 'azure', nodeProps.adlsCredentials);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 'adls'">
            <v-list-item-title class="mb-2">ADLS Container Name <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.adlsContainer">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.adlsContainer" @input="filterTextField($event, 'adlsContainer')" variant="outlined" hide-details
                clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource === 'adls'">
            <v-list-item-title class="mb-2">ADLS File Path <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.adlsFilePath">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.adlsFilePath" @input="filterTextField($event, 'adlsFilePath')" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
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

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.fileSource">
            <v-list-item-title class="mb-2">File Row Limit
                <v-tooltip :text="fieldTooltips.fileRowLimit">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.fileRowLimit" @input="filterRowLimit" variant="outlined"
                hide-details clearable density="comfortable"></v-text-field>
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
            <v-text-field label="" v-model="nodeProps.dataBackbone" @input="filterTextField($event, 'dataBackbone')" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>
    </v-list>
    <DialogAddCredentials 
        ref="addCredentialsDialog" 
        :nodeProps="nodeProps" 
        :credentialsProp="nodeProps.fileSource === 'adls' ? 'adlsCredentials' : 's3Credentials'" 
    />
</template>

<script>
import DialogAddCredentials from '@/components/Dialogs/DialogAddCredentials';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import optionalFieldsMixin from '@/mixins/optionalFieldsMixin';

import klcService from '@/klcService';
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

// Import select statement options
import allowableFileTypes from '@/data/allowableFileTypesInput.json';
import { getAllowableFileSources } from '@/data/allowableFileSources.js';
import inputFieldValidation from '@/data/inputFieldValidation.json';

export default {
    name: 'DataFlowInputFileProperties',
    mixins: [optionalFieldsMixin],
    components: {
        DialogAddCredentials,
        DataFlowCoreProperties
    },
    data() {
        return {
            fileData: null,
            allowableFileTypes,
            allowableCacheDFOptions: [
                { title: "None", value: null },
                { title: "Yes", value: true },
                { title: "No", value: false }
            ],
            requiredFields: {
                "local": ["alias", "fileSource", "fileType", "fileName"],
                "s3": ["alias", "fileSource", "fileType", "s3BucketName", "s3FilePath"],
                "adls": ["alias", "fileSource", "fileType", "adlsContainer", "adlsFilePath"]
            }
        };
    },
    computed: {
        allowableFileSources() {
            const storageProvider = this.$store.state.envParameters?.storageProvider || 'AWS';
            return getAllowableFileSources(storageProvider);
        },
        project() {
            return this.$store.getters.getProjectDetails;
        },
        dataFlow() {
            return this.$store.getters.getDataFlowDetails;
        },
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeFileType() {
            return this.nodeProps.fileType;
        },
        nodeFileSource() {
            return this.nodeProps.fileSource;
        },
        nodeS3Credentials() {
            return this.nodeProps.s3Credentials;
        },
        nodeAdlsCredentials() {
            return this.nodeProps.adlsCredentials;
        },
        allowableCredentials() {
            // Return appropriate credentials based on file source
            const credType = this.nodeProps.fileSource === 'adls' ? 'azure' : 'aws';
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
            return 'input-file';
        },
        
        getValidFields() {
            return ['cacheDF', 'srcNumberOfRepartitions'];
        },
        async saveNodeProperties() {
            const np = this.nodeProps;

            // Has file source type been provided?
            if (!np.fileSource) {
                return { success: false, err: 'Must enter a value for all required fields.' };
            }

             // Lookup other required fields for source type
            const requiredFields = this.requiredFields[np.fileSource] ? [...this.requiredFields[np.fileSource]] : [];
            // Add sheet name requirement for Excel files
            if (np.fileType === 'xlsx' || np.fileType === 'xlsm') {
                requiredFields.push('excelSheetName');
            }
            // Add table index requirement for Word and PDF files
            if (np.fileType === 'docx' || np.fileType === 'pdf') {
                requiredFields.push('documentTableIndex');
                requiredFields.push('fileHasHeaders');
            }
            // Add file headers requirement for CSV and delimited files
            if (np.fileType === 'csv' || np.fileType === 'delimited') {
                requiredFields.push('fileHasHeaders');
            }

            // Validate other required fields
            for (const rf of requiredFields) {
                if (!np[rf] && np[rf] !== 0) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', np.alias)) {
                return { success: false, err: `Output name "${ np.alias }" already used for another node.` };
            }

            // Save file back to server
            if (this.fileData) {
                const res = await klcService.uploadFileData(this.project.name, this.project.version, this.dataFlow.name, this.nodeId, this.fileData);
                if (res.success) {
                    np.fileData = {
                        name: this.fileData.name,
                        size: this.fileData.size,
                        type: this.fileData.type,
                    };
                } else {
                    np.fileData = {};
                    return { success: false, err: 'Could not save uploaded file.' };
                }
            }

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);
            
            return { success: true };
        },
        filterRowLimit(event) {
            const newValue = event.target.value;
            this.nodeProps.fileRowLimit = validateInputField('fileRowLimit', newValue);
        },
        filterOutputName(event) {
            const pattern = 'a-z0-9_';
            const newValue = event.target.value;
            this.nodeProps.alias = filterInputValue(newValue, pattern);
        },
        triggerFileInput() {
            const fileInput = this.$refs.fileInput;
            if (fileInput) {
                fileInput.click();
            }
        },
        async handleUploadedFile(event) {
            const file = event.target.files[0];
            if (file && file.name) {                
                this.nodeProps.fileName = file.name;
                this.fileData = file;
                
                // Reset file input
                event.target.files = null;
                event.target.value = '';
            }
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
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        }
    },
    watch: {
        nodeId() {
            this.fileData = null;
        },
        nodeFileType() {
            const np = this.nodeProps;
            if (np.fileType !== 'csv' && np.fileType !== 'delimited' && np.fileType !== 'docx' && np.fileType !== 'pdf') {
                np.fileHasHeaders = null;
            }
            if (np.fileType !== 'delimited') {
                np.fileDelimiter = null;
            }
            if (np.fileType !== 'xlsx' && np.fileType !== 'xlsm') {
                np.excelSheetName = null;
            }
            if (np.fileType !== 'docx' && np.fileType !== 'pdf') {
                np.documentTableIndex = null;
            }
        },
        nodeFileSource() {
            const np = this.nodeProps;
            switch (np.fileSource) {
                case 'local': {
                    np.s3Credentials = null;
                    np.s3BucketName = null;
                    np.s3FilePath = null;
                    np.crossAccountRoleArn = null;
                    np.fileRowLimit = null;
                    break;
                }
                case 's3': {
                    np.fileName = null;
                    np.fileRowLimit = null;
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
        this.getCredentialsList();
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