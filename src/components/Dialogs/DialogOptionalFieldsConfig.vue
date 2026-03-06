<template>
    <v-dialog v-model="isDialogOpen" max-width="750px">
        <v-card class="pa-4">
            <!-- Loading overlay -->
            <v-overlay v-model="loading" contained class="d-flex align-center justify-center">
                <div class="d-flex align-center justify-center flex-column text-center">
                    <v-progress-circular indeterminate size="64" color="primary" class="mb-4">
                    </v-progress-circular>
                    <div class="text-h6 mb-2">Loading Optional Fields Configuration...</div>
                    <div class="text-body-2">Please wait while we process your file</div>
                </div>
            </v-overlay>
            
            <v-card-title>
                <v-icon class="mr-2">mdi-cog-outline</v-icon>
                Project Optional Fields Configuration
            </v-card-title>
            <v-card-subtitle class="mb-6 text-wrap">
                <span>Upload an optional fields configuration file or manually configure which optional fields should be visible across all flows in this project.</span>
            </v-card-subtitle>
            
            <v-card-text class="px-6 py-2">
                <v-alert 
                    v-if="configStatus" 
                    :type="configStatus.type" 
                    class="mb-3" 
                    dismissible
                    @click:close="configStatus = null">
                    {{ configStatus.message }}
                </v-alert>
                
                <!-- Upload section -->
                <div class="mb-6 w-75">
                    <p class="text-body-1 mb-4">Upload Optional Fields Configuration</p>
                    <v-text-field 
                        v-if="!loading"
                        class="mb-2" 
                        label="" 
                        v-model="fileName" 
                        @click="triggerFileInput()" 
                        placeholder="Upload JSON File" 
                        prepend-inner-icon="mdi-paperclip" 
                        variant="outlined" 
                        readonly 
                        hide-details 
                        clearable 
                        density="comfortable" 
                        :disabled="loading">
                    </v-text-field>
                    
                    <!-- Loading button when file is being processed -->
                    <v-btn 
                        v-if="loading"
                        class="mb-2 w-100 d-flex justify-center align-center" 
                        variant="outlined" 
                        disabled
                        loading
                        size="large">
                        Processing {{ fileName }}...
                    </v-btn>

                    <!-- Hidden file input -->
                    <input type="file" ref="fileInput" accept=".json" style="display: none" @change="handleConfigFileUpload" />
                </div>

                <v-divider class="my-8"></v-divider>

                <!-- Show configuration options section -->
                <div class="mb-6">
                    <v-row class="ma-0" align="center">
                        <v-col>
                            <p class="text-body-1 mb-4">Manage Optional Fields Configuration</p>
                        </v-col>
                        <v-col cols="auto">
                            <v-tooltip text="Download Configuration">
                                <template v-slot:activator="{ props: downloadProps }">
                                    <v-btn class="download-btn" v-bind="downloadProps" @click="downloadConfiguration" variant="text">
                                        <v-icon>mdi-download-circle-outline</v-icon>
                                    </v-btn>
                                </template>
                            </v-tooltip>
                        </v-col>
                    </v-row>
                    
                    <v-table v-if="optionalFieldsArray && optionalFieldsArray.length > 0" class="border-sm" density="compact">
                        <thead>
                            <tr>
                                <th class="text-left">Node Type</th>
                                <th class="text-left">Field Name</th>
                                <th class="text-center" width="100">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(item, index) in optionalFieldsArray" :key="index">
                                <td class="text-wrap text-left" style="width: auto;">
                                    <v-text-field 
                                        class="text-optional-fields" 
                                        v-model="item.nodeType" 
                                        placeholder="Node type" 
                                        hide-details 
                                        variant="text" />
                                </td>
                                <td class="text-wrap text-left" style="width: auto;">
                                    <v-text-field 
                                        class="text-optional-fields" 
                                        v-model="item.fieldName" 
                                        placeholder="Field name" 
                                        hide-details 
                                        variant="text" />
                                </td>
                                <td class="text-center" style="width: 100px;">
                                    <v-tooltip text="Delete optional field">
                                        <template v-slot:activator="{ props }">
                                            <v-btn v-bind="props" density="compact" icon="mdi-trash-can" size="small" variant="plain" @click="removeOptionalField(index)"></v-btn>
                                        </template>
                                    </v-tooltip>
                                </td>
                            </tr>
                        </tbody>
                    </v-table>
                    
                    <!-- Empty state -->
                    <v-card v-if="!optionalFieldsArray || optionalFieldsArray.length === 0" variant="outlined" class="pa-3 text-medium-emphasis mb-2">
                        No optional fields configured yet.
                    </v-card>

                    <!-- Add new variable button -->
                    <v-btn 
                        @click="addOptionalField" 
                        variant="text" 
                        prepend-icon="mdi-plus" 
                        class="mt-2">
                        ADD NEW OPTIONAL FIELD
                    </v-btn>
                </div>
            </v-card-text>
            
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="cancelDialog" :disabled="saving || loading">
                    Cancel
                </v-btn>
                <v-btn variant="text" @click="saveConfiguration" :disabled="saving || loading" :loading="saving">
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
import klcService from '@/klcService';

export default {
    name: 'DialogOptionalFieldsConfig',
    data() {
        return {
            isDialogOpen: false,
            configStatus: null,
            editableConfig: {},
            originalConfig: {},
            saving: false,
            loading: false,
            fileName: '',
            optionalFieldsArray: [], // Array of { nodeType, fieldName } objects
            availableFields: {
                'input-file': ['cacheDF', 'srcNumberOfRepartitions'],
                'input-database': ['cacheDF', 'srcNumberOfRepartitions'],
                'sql-query': ['cacheDF', 'dataFileLocation'],
                'data-merge': ['cacheDF'],
                'output-file': ['database', 'table', 'format']
            }
        };
    },
    computed: {
        currentConfig() {
            return this.$store.getters.getOptionalFieldsConfig;
        },
        hasAnyFieldsSelected() {
            return Object.keys(this.editableConfig).some(nodeType => 
                this.editableConfig[nodeType] && this.editableConfig[nodeType].length > 0
            );
        }
    },
    methods: {
        openDialog() {
            this.isDialogOpen = true;
            this.configStatus = null;
            this.saving = false;
            this.loading = false;
            this.fileName = '';
            // Store original config for cancel functionality
            this.originalConfig = { ...this.currentConfig } || {};
            // Initialize editable config with current store values or empty object if no config exists
            this.editableConfig = this.currentConfig ? { ...this.currentConfig } : {};
            // Convert to array format for the table
            this.optionalFieldsArray = this.transformToArray(this.editableConfig);
        },
        
        closeDialog() {
            this.isDialogOpen = false;
            this.configStatus = null;
            this.saving = false;
            this.loading = false;
            this.fileName = '';
        },
        
        cancelDialog() {
            // Revert to original configuration
            this.$store.commit('setOptionalFieldsConfig', Object.keys(this.originalConfig).length === 0 ? null : this.originalConfig);
            this.editableConfig = { ...this.originalConfig };
            this.closeDialog();
        },
        
        async saveConfiguration() {
            this.saving = true;
            this.configStatus = null; // Clear any existing messages
            try {
                // Convert array back to object format before saving
                const configToSave = this.transformToObject(this.optionalFieldsArray);
                
                const { projectName, projectId } = this.$store.state;
                
                const response = await klcService.updateProject(projectName, projectId, {
                    optionalFieldsConfig: Object.keys(configToSave).length > 0 ? configToSave : null
                });
                
                if (response.success) {
                    // Update store with saved configuration
                    this.$store.commit('setOptionalFieldsConfig', Object.keys(configToSave).length > 0 ? configToSave : null);
                    
                    // Close dialog immediately without any success message
                    this.closeDialog();
                } else {
                    throw new Error(response.error || 'Failed to save configuration');
                }
            } catch (error) {
                this.configStatus = {
                    type: 'error',
                    message: 'Error saving configuration: ' + (error.message || 'Unknown error')
                };
                this.saving = false;
            }
        },
        
        triggerFileInput() {
            if (this.loading) return;
            const fileInput = this.$refs.fileInput;
            if (fileInput) {
                fileInput.click();
            }
        },

        async handleConfigFileUpload(event) {
            const file = event.target.files[0];
            if (!file || !file.name) return;

            this.loading = true;
            this.fileName = file.name;
            this.configStatus = null;

            try {
                const validExtensions = ['.json'];
                const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));

                if (!validExtensions.includes(fileExtension)) {
                    throw new Error('Please upload a JSON file');
                }

                const content = await file.text();
                const parsedConfig = this.parseConfigFile(content);
                
                // Validate the configuration structure
                this.validateConfigStructure(parsedConfig);
                
                this.editableConfig = { ...parsedConfig };
                
                // Update the array format as well
                this.optionalFieldsArray = this.transformToArray(parsedConfig);
                
                this.configStatus = {
                    type: 'success',
                    message: 'Configuration file uploaded successfully!'
                };

            } catch (err) {
                this.configStatus = {
                    type: 'error',
                    message: err.message
                };
                this.editableConfig = {};
            } finally {
                event.target.value = '';
                this.loading = false;
            }
        },

        parseConfigFile(content) {
            try {
                const parsed = JSON.parse(content);

                // Validate that it's an object with node type keys and array values
                if (typeof parsed !== 'object' || parsed === null) {
                    throw new Error('Configuration must be a JSON object');
                }

                // Validate structure and content
                for (const [nodeType, fields] of Object.entries(parsed)) {
                    if (!Array.isArray(fields)) {
                        throw new Error(`Configuration for "${nodeType}" must be an array of field names`);
                    }
                    
                    // Check each field is a string
                    for (const field of fields) {
                        if (typeof field !== 'string') {
                            throw new Error(`All field names must be strings. Invalid field in "${nodeType}": ${field}`);
                        }
                    }
                }

                return parsed;

            } catch (error) {
                if (error instanceof SyntaxError) {
                    throw new Error('Invalid JSON format');
                }
                throw error;
            }
        },

        validateConfigStructure(config) {
            // Check if the configuration contains valid node types and fields
            for (const [nodeType, fields] of Object.entries(config)) {
                if (!this.availableFields[nodeType]) {
                    console.warn(`Unknown node type "${nodeType}" in configuration. Skipping validation for this type.`);
                    continue;
                }
                
                const availableFieldsForNode = this.availableFields[nodeType];
                for (const field of fields) {
                    if (!availableFieldsForNode.includes(field)) {
                        console.warn(`Unknown field "${field}" for node type "${nodeType}". This field will be ignored.`);
                    }
                }
            }
        },

        downloadConfiguration() {
            const configToDownload = this.transformToObject(this.optionalFieldsArray);
            if (configToDownload && Object.keys(configToDownload).length > 0) {
                const dataStr = JSON.stringify(configToDownload, null, 2);
                const dataBlob = new Blob([dataStr], { type: 'application/json' });
                const url = URL.createObjectURL(dataBlob);
                
                const link = document.createElement('a');
                link.href = url;
                link.download = 'optional-fields-config.json';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                URL.revokeObjectURL(url);
            }
        },

        // Helper functions to transform between object and array formats
        transformToArray(configObj) {
            if (!configObj) return [];
            const result = [];
            Object.entries(configObj).forEach(([nodeType, fields]) => {
                if (Array.isArray(fields)) {
                    fields.forEach(fieldName => {
                        result.push({
                            nodeType: nodeType,
                            fieldName: fieldName
                        });
                    });
                }
            });
            return result;
        },

        transformToObject(configArray) {
            if (!configArray) return {};
            const result = {};
            
            // Filter out entries with blank node types or field names
            const filteredArray = configArray.filter(item =>
                item.nodeType && item.nodeType.trim().length > 0 &&
                item.fieldName && item.fieldName.trim().length > 0
            );
            
            filteredArray.forEach(item => {
                if (!result[item.nodeType]) {
                    result[item.nodeType] = [];
                }
                if (!result[item.nodeType].includes(item.fieldName)) {
                    result[item.nodeType].push(item.fieldName);
                }
            });
            
            return result;
        },

        addOptionalField() {
            this.optionalFieldsArray.push({
                nodeType: '',
                fieldName: ''
            });
        },

        removeOptionalField(index) {
            this.optionalFieldsArray.splice(index, 1);
        }
    }
}
</script>

<style scoped>
.v-card-title {
    display: flex;
    align-items: center;
}

.download-btn {
    height: 40px;
    border: 1px solid;
    border-color: gray;
    font-size: 16px;
}

.text-optional-fields {
    input {
        font-size: 11pt !important;
        padding: 0 !important;
        margin: 0 !important;
        text-align: left !important;
    }
}
</style>