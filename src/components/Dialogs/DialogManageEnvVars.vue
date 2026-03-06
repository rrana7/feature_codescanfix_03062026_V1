<template>
<v-dialog data-cy="env-vars-dialog" v-model="isDialogOpen" max-width="750px">
    <v-card class="pa-4">
        <!-- Loading overlay -->
        <v-overlay v-model="loading" contained class="d-flex align-center justify-center" style="position: absolute; top: 0; left: 0; right: 0; bottom: 0;">
            <div class="d-flex align-center justify-center flex-column text-center">
                <v-progress-circular indeterminate size="64" color="primary" class="mb-4">
                </v-progress-circular>
                <div class="text-h6 mb-2">Loading Environment Variables...</div>
                <div class="text-body-2">Please wait while we process your file</div>
            </div>
        </v-overlay>
        <v-card-title>
            <span class="text-h5">Environment Variables</span>
        </v-card-title>
        <v-card-subtitle class="mb-6 text-wrap">
            <span>Upload an environment variables files using the file input below. Once uploaded, your variables will appear in the table below where you can manage them.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">
            <!-- New environment variables section -->
            <div class="mb-6 w-75">
                <p class="text-body-1 mb-4">Upload New Environment Variables</p>
                <v-text-field 
                    v-if="!loading"
                    class="mb-2" 
                    label="" 
                    v-model="fileName" 
                    @click="triggerFileInput()" 
                    placeholder="Upload File" 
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
                <input type="file" ref="fileInput" accept=".env,.properties,.json" style="display: none" @change="handleEnvFileUpload" />
            </div>

            <v-divider class="my-8"></v-divider>

            <!-- Show environment variables section -->
            <div class="mb-6">
                <v-row class="ma-0" align="center">
                    <v-col>
                        <p class="text-body-1 mb-4">Manage Existing Environment Variables</p>
                    </v-col>
                    <v-col cols="auto">
                        <v-tooltip text="Download Environment Variables">
                            <template v-slot:activator="{ props: saveResultsProps }">
                                <v-btn class="download-btn" v-bind="saveResultsProps" @click="downloadEnvVars" variant="text">
                                    <v-icon>mdi-download-circle-outline</v-icon>
                                </v-btn>
                            </template>
                        </v-tooltip>
                    </v-col>
                </v-row>
                <v-table v-if="envVars && envVars.length > 0" class="border-sm" density="compact">
                    <thead>
                        <tr>
                            <th class="text-left">Key</th>
                            <th class="text-left">Value</th>
                            <th class="text-center" width="100">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(item, index) in envVars" :key="index">
                            <td class="text-wrap">
                                <v-text-field data-cy="variable-name" class="text-env-vars" v-model="item.key" placeholder="Environment variable name" hide-details variant="text" />
                            </td>
                            <td class="text-wrap">
                                <v-text-field data-cy="variable-value" class="text-env-vars" v-model="item.value" placeholder="Environment variable value" hide-details variant="text" />
                            </td>
                            <td class="text-center">
                                <v-tooltip text="Delete environment variable">
                                    <template v-slot:activator="{ props }">
                                        <v-btn v-bind="props" density="compact" icon="mdi-trash-can" size="small" variant="plain" @click="deleteEnvVar(item.key)"></v-btn>
                                    </template>
                                </v-tooltip>
                            </td>
                        </tr>
                    </tbody>
                </v-table>

                <v-card v-else variant="outlined" class="pa-3 text-medium-emphasis">
                    No environment variables loaded yet.
                </v-card>

                <!-- Add new variable button -->
                <v-btn data-cy="add-new-variable" class="mt-4" variant="text" prepend-icon="mdi-plus" @click="addNewVariable" size="small" density="comfortable">
                    Add new variable
                </v-btn>
            </div>

            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog" :disabled="loading">
                Cancel
            </v-btn>
            <v-btn data-cy="save-env-vars" variant="text" @click="saveDialog" :disabled="loading">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>


<script>
import klcService from '@/klcService';
import { updateDataFlowEnvVars } from '@/js/dataFlowFunctions';

const transformToArray = (envVarsObj) => {
    if (!envVarsObj) return [];
    return Object.entries(envVarsObj).map(([key, value]) => ({
        key,
        value
    }));
};

const transformToObject = (envVarsArray) => {
    if (!envVarsArray) return {};
    return envVarsArray.reduce((obj, item) => {
        obj[item.key] = item.value;
        return obj;
    }, {});
};

export default {
    name: 'DialogManageEnvVars',
    data() {
        return {
            isDialogOpen: false,
            fileName: '',
            envVars: [], // Array of { key, value } objects
            showValidationAlert: false,
            validationAlertText: '',
            loading: false
        };
    },
    methods: {
        async openDialog() {
            this.fileName = '';
            this.envVars = transformToArray(this.$store.state.dataFlowEnvVars);
            this.showValidationAlert = false;
            this.validationAlertText = '';
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            // Filter out entries with blank keys before saving
            const filteredVars = this.envVars.filter(item =>
                item.key && item.key.trim().length > 0
            );

            const envVarsObj = transformToObject(filteredVars);
            updateDataFlowEnvVars(envVarsObj);
            this.isDialogOpen = false;
        },
        triggerFileInput() {
            if (this.loading) return;
            const fileInput = this.$refs.fileInput;
            if (fileInput) {
                fileInput.click();
            }
        },
        async handleEnvFileUpload(event) {
            const file = event.target.files[0];
            if (!file || !file.name) return;

            this.loading = true;
            this.fileName = file.name;
            this.showValidationAlert = false;
            this.validationAlertText = '';

            try {
                const validExtensions = ['.env', '.properties', '.json'];
                const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));

                if (!validExtensions.includes(fileExtension)) {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Please upload a .env, .properties, or .json file';
                    this.envVars = [];
                    return;
                }

                const content = await file.text();
                let parsedJson;

                if (fileExtension === '.json') {
                    parsedJson = this.parseJsonFile(content);
                } else {
                    parsedJson = this.parseEnvFileToJson(content);
                }

                this.envVars = transformToArray(parsedJson);

            } catch (err) {
                this.showValidationAlert = true;
                this.validationAlertText = err.message;
                this.envVars = [];
            } finally {
                event.target.value = '';
                this.loading = false;
            }
        },
        parseJsonFile(content) {
            try {
                const parsed = JSON.parse(content);

                // Validate that it's a flat object with string values
                for (const [key, value] of Object.entries(parsed)) {
                    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
                        throw new Error(`Invalid value type for key "${key}". Values must be strings, numbers, or booleans.`);
                    }
                }

                // Convert all values to strings
                return Object.entries(parsed).reduce((acc, [key, value]) => {
                    acc[key] = String(value);
                    return acc;
                }, {});

            } catch (error) {
                if (error instanceof SyntaxError) {
                    throw new Error('Invalid JSON format');
                }
                throw error;
            }
        },
        parseEnvFileToJson(content) {
            const json = {};

            const lines = content.split('\n');

            lines.forEach((line, index) => {
                // Skip empty lines
                if (!line.trim()) return;

                // Handle comments
                if (line.trim().startsWith('#') || line.trim().startsWith('!')) return;

                // Simple split on first '=' 
                const [key, ...valueParts] = line.split('=');

                if (key && valueParts.length) {
                    const trimmedKey = key.trim();
                    // Join value parts in case value contains = signs
                    const value = valueParts.join('=').trim();

                    // Remove quotes if present
                    const cleanValue = value.replace(/^["']|["']$/g, '');

                    json[trimmedKey] = cleanValue;
                } else {
                    throw new Error(`Invalid format at line ${index + 1}: ${line}`);
                }
            });

            return json;
        },
        addNewVariable() {
            this.envVars.push({
                key: '',
                value: ''
            });
        },
        deleteEnvVar(keyToDelete) {
            this.envVars = this.envVars.filter(({ key }) => key !== keyToDelete);
        },
        downloadEnvVars() {
        if(this.envVars && this.envVars.length > 0) {
            klcService.saveFileData('env_vars', this.envVars, 'properties');
        }
    }
    }
}
</script>

<style lang="scss">
.text-env-vars {
    input {
        font-size: 11pt !important;
        padding: 0 !important;
        margin: 0 !important;
    }
}
.download-btn {
    height: 55px;
    border: 1px solid;
    border-color: gray;
    font-size: 20px;
}
</style>
