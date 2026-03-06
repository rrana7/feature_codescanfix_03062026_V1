<template>
    <v-card class="mb-4">
        <v-card-title>
            <v-icon class="mr-2">mdi-cog-outline</v-icon>
            Optional Fields Configuration
        </v-card-title>
        <v-card-subtitle>
            Configure which optional fields should be visible across all flows in this project
        </v-card-subtitle>
        
        <v-card-text>
            <v-text-field 
                class="mb-2" 
                label="" 
                v-model="fileName" 
                @click="triggerFileInput()" 
                placeholder="Upload project configuration JSON" 
                prepend-inner-icon="mdi-upload" 
                variant="outlined" 
                readonly 
                hide-details 
                clearable 
                density="comfortable"
                @click:clear="clearFileSelection">
            </v-text-field>
            
            <!-- Hidden file input -->
            <input type="file" ref="fileInput" accept=".json" style="display: none" @change="handleConfigUpload" />
            
            <v-alert 
                v-if="configStatus" 
                :type="configStatus.type" 
                class="mt-3" 
                dismissible
                @click:close="configStatus = null">
                {{ configStatus.message }}
            </v-alert>
            
            <!-- Show current configuration -->
            <div v-if="currentConfig" class="mt-4">
                <div class="d-flex align-center mb-3">
                    <h3>Current Configuration</h3>
                </div>
                <v-table density="compact">
                    <thead>
                        <tr>
                            <th class="text-left">Node Type</th>
                            <th class="text-left">Optional Fields</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(fields, nodeType) in currentConfig" :key="nodeType">
                            <td class="font-weight-medium">{{ nodeType }}</td>
                            <td>{{ fields.join(', ') }}</td>
                        </tr>
                    </tbody>
                </v-table>
            </div>
            
            <!-- Clear configuration button -->
            <div class="d-flex justify-end mt-3" v-if="currentConfig">
                <v-btn 
                    variant="outlined" 
                    color="error" 
                    @click="clearConfiguration">
                    <v-icon class="mr-2">mdi-close</v-icon>
                    Clear Configuration
                </v-btn>
            </div>
        </v-card-text>
    </v-card>
</template>

<script>
export default {
    name: 'ProjectOptionalFieldsConfig',
    data() {
        return {
            fileName: '',
            configStatus: null
        };
    },
    computed: {
        currentConfig() {
            return this.$store.getters.getOptionalFieldsConfig;
        }
    },
    methods: {
        triggerFileInput() {
            this.$refs.fileInput.click();
        },
        
        clearFileSelection() {
            this.fileName = '';
            this.$refs.fileInput.value = '';
        },
        
        async handleConfigUpload(event) {
            const files = event.target.files;
            if (!files || files.length === 0) {
                this.fileName = '';
                return;
            }
            
            const file = files[0];
            this.fileName = file.name;
            
            if (!file.name.endsWith('.json')) {
                this.configStatus = {
                    type: 'error',
                    message: 'Please upload a valid JSON file'
                };
                return;
            }
            
            try {
                const text = await this.readFileAsText(file);
                const config = JSON.parse(text);
                
                // Validate configuration structure
                if (!this.validateConfiguration(config)) {
                    this.configStatus = {
                        type: 'error',
                        message: 'Invalid configuration format. Please check the JSON structure.'
                    };
                    return;
                }
                
                // Save to store
                this.$store.commit('setOptionalFieldsConfig', config);
                
                this.configStatus = {
                    type: 'success',
                    message: 'Project configuration loaded successfully! All flows will now use these settings.'
                };
                
                // Hide status message after 5 seconds
                setTimeout(() => {
                    this.configStatus = null;
                }, 5000);
                
            } catch (error) {
                this.configStatus = {
                    type: 'error',
                    message: 'Error parsing JSON file: ' + error.message
                };
            }
        },
        
        readFileAsText(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result);
                reader.onerror = (e) => reject(e);
                reader.readAsText(file);
            });
        },
        
        validateConfiguration(config) {
            // Valid node types and their valid fields
            const validConfig = {
                'input-file': ['cacheDF'],
                'input-database': ['cacheDF'],
                'sql-query': ['cacheDF'],
                'data-merge': ['cacheDF'],
                'output-file': ['database', 'table', 'format']
            };
            
            // Check if all keys in config are valid node types
            for (const nodeType in config) {
                if (!validConfig[nodeType]) {
                    return false;
                }
                
                // Check if all fields for this node type are valid
                if (!Array.isArray(config[nodeType])) {
                    return false;
                }
                
                const configFields = config[nodeType];
                const validFields = validConfig[nodeType];
                
                if (!configFields.every(field => validFields.includes(field))) {
                    return false;
                }
            }
            
            return true;
        },
        
        clearConfiguration() {
            this.$store.commit('setOptionalFieldsConfig', null);
            this.fileName = '';
            this.$refs.fileInput.value = '';
            this.configStatus = {
                type: 'info',
                message: 'Configuration cleared. Optional fields are now hidden across all flows.'
            };
            
            setTimeout(() => {
                this.configStatus = null;
            }, 3000);
        }
    }
}
</script>

<style scoped>
.v-card-title {
    display: flex;
    align-items: center;
}
</style>