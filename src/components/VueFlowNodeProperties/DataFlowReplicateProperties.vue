<template>
    <v-list>
        <!-- Core Node Properties -->
        <DataFlowCoreProperties />
        
        <!-- Supplemental Node Properties -->
        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">AWS Credentials</v-list-item-title>
            <div class="flex-container">
                <v-select label="" v-model="nodeProps.s3Credentials" :items="allowableCredentials" variant="outlined"
                    hide-details density="comfortable" class="flex-item" clearable></v-select>
                <v-tooltip text="Edit selected AWS Credentials">
                    <template v-slot:activator="{ props }">
                        <v-btn :disabled="!nodeProps.s3Credentials" v-bind="props" class="flex-item shrink-btn"
                            variant="plain"
                            @click="this.openAddCredentialsDialog('existing', 'aws', nodeProps.s3Credentials);">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <!-- <v-list-item class="pa-2 mb-2" key="1">
            <v-list-item-title class="mb-2">Source Name <span class="text-red">*</span></v-list-item-title>
            <v-select label="" v-model="nodeProps.sourceName" :items="nodeInputs" variant="outlined" hide-details density="comfortable"></v-select>
        </v-list-item> -->

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Source ADLS Container <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.s3BucketName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.sourceS3BucketName" @input="filterTextField($event, 's3BucketName')" variant="outlined" hide-details
                clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Source ADLS File Path <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.s3FilePath">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.sourceS3FilePath" @input="filterTextField($event, 's3FilePath')" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Target ADLS Container <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.s3BucketName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.targetS3BucketName" @input="filterTextField($event, 's3BucketName')" variant="outlined" hide-details
                clearable density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Target ADLS File Path <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.s3FilePath">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field class="mb-2" label="" v-model="nodeProps.targetS3FilePath" @input="filterTextField($event, 's3FilePath')" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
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
    </v-list>
    <DialogAddCredentials ref="addCredentialsDialog" :nodeProps="nodeProps" credentialsProp="s3Credentials" />
</template>

<script>
import DialogAddCredentials from '@/components/Dialogs/DialogAddCredentials';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';

import klcService from '@/klcService';
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';
import { validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

// Import select statement options
import inputFieldValidation from '@/data/inputFieldValidation.json';

export default {
    name: 'DataFlowInputFileProperties',
    components: {
        DialogAddCredentials,
        DataFlowCoreProperties
    },
    data() {
        return {
            requiredFields: ['alias', 'sourceS3BucketName', 'sourceS3FilePath', 'targetS3BucketName', 'targetS3FilePath']
        };
    },
    methods: {
        saveNodeProperties() {
            // Check for all required field values
            const np = this.nodeProps;
            for (const rf of this.requiredFields) {
                if (!np[rf] || (Array.isArray(np[rf]) && np[rf].length == 0)) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', this.nodeProps.alias)) {
                return { success: false, err: `Output name "${ this.nodeProps.alias }" already used for another node.` };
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
                childComponent.openDialog(editMode, credentialsType, credentialsName);
            }
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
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
        }
    },
    computed: {
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        nodeS3Credentials() {
            return this.nodeProps.s3Credentials;
        },
        allowableCredentials() {
            const credentials = this.$store.getters.getCredentialsList('aws') || [];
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
        nodeS3Credentials() {
            const s3Credentials = this.nodeProps.s3Credentials;
            if (s3Credentials === 'ADD_NEW_CREDENTIALS') {
                this.openAddCredentialsDialog('new', 'aws');
                this.nodeProps.s3Credentials = null;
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