<template>
<v-dialog data-cy="import-dialog" v-model="isDialogOpen" max-width="600px" persistent>
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Import File</span>
        </v-card-title>
        <v-card-subtitle class="mb-4">
            <span>Must select a file type and then upload corresponding file.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">
            <!-- Show progress section when importing -->
            <div v-if="isImporting" class="mb-6">
                <v-card variant="outlined" class="pa-4">
                    <div class="text-center mb-3">
                        <v-icon size="48" color="primary" class="mb-2">mdi-cloud-upload</v-icon>
                        <div class="text-h6">{{ importProgressText }}</div>
                    </div>
                    
                    <v-progress-linear
                        :model-value="importProgress"
                        color="primary"
                        height="8"
                        rounded
                        class="mb-2"
                    ></v-progress-linear>
                    
                    <div class="text-caption text-center text-medium-emphasis">
                        {{ importProgress }}% complete
                    </div>
                    
                    <!-- Additional info if available -->
                    <!-- Hidden: Token and file size information
                    <div v-if="importProgressInfo" class="mt-3 text-caption">
                        <div v-if="importProgressInfo.estimatedTokens" class="text-medium-emphasis">
                            Estimated tokens: {{ importProgressInfo.estimatedTokens.toLocaleString() }}
                        </div>
                        <div v-if="importProgressInfo.xmlSize" class="text-medium-emphasis">
                            Original size: {{ formatBytes(importProgressInfo.xmlSize) }}
                        </div>
                        <div v-if="importProgressInfo.optimizedSize" class="text-medium-emphasis">
                            Optimized size: {{ formatBytes(importProgressInfo.optimizedSize) }}
                        </div>
                    </div>
                    -->
                </v-card>
            </div>

            <!-- Show form when not importing -->
            <v-form v-if="!isImporting">
                <v-label class="mb-2">
                    File Type <span class="mx-1 text-red">*</span>
                </v-label>
                <v-select data-cy="import-type-dropdown" label="" v-model="fileType" :items="filteredImportTypes" variant="outlined" clearable="" density="comfortable"></v-select>
                
                <v-label class="mb-2">
                    File to Import <span class="mx-1 text-red">*</span>
                </v-label>

                <v-text-field class="mb-4" label="" v-model="fileName" @click="triggerFileInput()" placeholder="Upload File" prepend-inner-icon="mdi-paperclip" variant="outlined" readonly hide-details clearable density="comfortable"></v-text-field>

                <!-- Hidden file input -->
                <input type="file" ref="fileInput" accept=".json,.yaml,.yml,.item,.py,.yxmd,.yxmc,.yxwz" style="display: none" @change="handleFileUpload" />
            </v-form>
            
            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn data-cy="cancel-import" variant="text" @click="closeDialog" :disabled="isImporting">
                Cancel
            </v-btn>
            <v-btn data-cy="submit-import" variant="text" @click="saveDialog" :disabled="isImporting" :loading="isImporting">
                Submit
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import allowableImportTypes from '@/data/allowableImportTypes.json';
import klcService from '@/klcService';
import { saveCurrentDataFlow } from '@/js/dataFlowFunctions';

export default {
    name: 'DialogImportFile',
    data() {
        return {
            allowableImportTypes,
            filteredImportTypes: [],
            isDialogOpen: false,
            fileType: null,
            fileName: '',
            fileData: null,
            showValidationAlert: false,
            validationAlertText: '',
            isImporting: false,
            importProgress: 0,
            importProgressText: 'Starting import...',
            importProgressInfo: null
        };
    },
    methods: {
        openDialog() {
            // Get the project type
            const projectType = this.$store.state.projectType.toLowerCase();

            // Filter code generation options for the project type
            this.filteredImportTypes = this.allowableImportTypes.filter((x) => projectType === 'rules' ? x.rulesType : x.etlType);

            this.fileType = null;
            this.fileName = '';
            this.fileData = null;
            this.showValidationAlert = false;
            this.validationAlertText = '';
            this.isImporting = false;
            this.importProgress = 0;
            this.importProgressText = 'Starting import...';
            this.importProgressInfo = null;
            this.isDialogOpen = true;
        },
        closeDialog() {
            if (!this.isImporting) {
                this.isDialogOpen = false;
            }
        },
        async saveDialog() {
            const fileType = this.fileType;
            const excelSheetName = this.excelSheetName;
            const fileData = this.fileData;

            // Check for required data
            if (!fileType || !fileData) {
                this.validationAlertText = 'Both fields are required.';
                this.showValidationAlert = true;
                return;
            }

            // Compile key data from store
            const { projectName, projectVersion, dataFlowName, dataFlowDescription, dataFlowEnvVars } = this.$store.state;
            
            // Check if this file type supports progress tracking
            const progressSupportedTypes = ['alteryx', 'yxmd', 'yxmc', 'yxwz', 'pyspark'];
            const useProgressTracking = progressSupportedTypes.includes(fileType);

            let res;
            
            if (useProgressTracking) {
                // Use new method with progress tracking
                this.isImporting = true;
                this.importProgress = 0;
                this.importProgressText = 'Starting import...';
                this.importProgressInfo = null;
                
                try {
                    res = await klcService.importDataFlowFileWithProgress(
                        projectName, 
                        projectVersion, 
                        dataFlowName, 
                        dataFlowDescription, 
                        fileType, 
                        fileData, 
                        dataFlowEnvVars,
                        (step, progress, data) => {
                            // Progress callback
                            this.importProgressText = step;
                            if (progress !== null && progress !== undefined) {
                                this.importProgress = progress;
                            }
                            
                            // Force Vue to update the UI
                            this.$forceUpdate();
                            
                            // Store additional info if provided
                            if (data.estimatedTokens || data.xmlSize || data.optimizedSize) {
                                this.importProgressInfo = {
                                    estimatedTokens: data.estimatedTokens,
                                    xmlSize: data.xmlSize,
                                    optimizedSize: data.optimizedSize
                                };
                            }
                        }
                    );
                } catch (error) {
                    console.error('Import error:', error);
                    this.isImporting = false;
                    this.validationAlertText = error.message || 'Import failed. Please check console for details.';
                    this.showValidationAlert = true;
                    return;
                }
                
                this.isImporting = false;
            } else {
                // Use original method for file types without progress tracking
                res = await klcService.importDataFlowFile(projectName, projectVersion, dataFlowName, dataFlowDescription, fileType, fileData, dataFlowEnvVars, excelSheetName);
            }
                
            // Load newly saved data flow data
            if (res.success) {
                // Update store with new flow data
                const dataFlow = res.data;
                dataFlow.reformat = true;
                await this.$store.commit('setDataFlow', dataFlow);
                
                // Wait for flow to load, then save to backend
                setTimeout(async () => {
                    const saveRes = await saveCurrentDataFlow();
                    if (saveRes.success) {
                        this.$store.dispatch('displaySuccessAlert', { message: 'Flow imported and saved successfully', duration: 3000 });
                        
                        // Clear unsaved changes flag after successful save
                        this.$store.commit('setUnsavedChanges', false);
                        this.$store.commit('clearDraftDataFlow', {
                            projectName,
                            projectVersion,
                            dataFlowName
                        });
                    } else {
                        this.$store.dispatch('displayValidationAlert', { message: 'Flow imported but failed to save to database', duration: 3000 });
                    }
                }, 1500);

            } else {
                this.validationAlertText = res.error || 'Could not import uploaded file.';
                this.showValidationAlert = true;
                return;
            }

            // If all checks passed, close dialog
            this.isDialogOpen = false;
        },
        triggerFileInput() {
            const fileInput = this.$refs.fileInput;
            if (fileInput) {
                fileInput.click();
            }
        },
        async handleFileUpload(event) {
            const file = event.target.files[0];
            if (!file || !file.name) return;

            try {
                const validExtensions = ['.json', '.yaml', '.yml', '.item', '.py', '.yxmd', '.yxmc', '.yxwz'];
                const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));

                if (validExtensions.includes(fileExtension)) {
                    this.showValidationAlert = false;
                    this.validationAlertText = '';

                    this.fileName = file.name;
                    this.fileData = file;

                    // Auto-select file type based on extension
                    if (fileExtension === '.json') {
                        this.fileType = 'json';
                    } else if (fileExtension === '.yaml' || fileExtension === '.yml') {
                        this.fileType = 'yaml';
                    } else if (fileExtension === '.item') {
                        this.fileType = 'talend';
                    } else if (fileExtension === '.py') {
                        this.fileType = 'pyspark';
                    } else if (fileExtension === '.yxmd' || fileExtension === '.yxmc' || fileExtension === '.yxwz') {
                        this.fileType = 'alteryx';
                    }

                } else {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Please upload a JSON, YAML, PySpark (.py), Talend Item, or Alteryx (.yxmd, .yxmc, .yxwz) file';

                    this.fileName = '';
                    this.fileData = null;
                    return;
                }

            } catch (err) {
                this.showValidationAlert = true;
                this.validationAlertText = err.message;
                this.fileName = '';
                this.fileData = null;

            } finally {
                event.target.value = '';
            }
        },
        formatBytes(bytes) {
            if (bytes === 0) return '0 Bytes';
            const k = 1024;
            const sizes = ['Bytes', 'KB', 'MB', 'GB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
        }
    }
}
</script>