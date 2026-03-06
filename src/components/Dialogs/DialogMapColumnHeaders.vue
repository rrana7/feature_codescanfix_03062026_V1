<template>
<v-dialog v-model="isDialogOpen" max-width="750px">
    <v-card class="pa-4">
        <!-- Loading overlay -->
        <v-overlay v-model="loading" contained class="d-flex align-center justify-center">
            <div class="d-flex align-center justify-center flex-column text-center">
                <v-progress-circular indeterminate size="64" color="primary" class="mb-4">
                </v-progress-circular>
                <div class="text-h6 mb-2">Loading Column Mappings...</div>
                <div class="text-body-2">Please wait while we process your file</div>
            </div>
        </v-overlay>
        <v-card-title>
            <span class="text-h5">Map Column Headers</span>
        </v-card-title>
        <v-card-subtitle class="mb-6 text-wrap">
            <span>Upload a CSV file with source-to-target column mappings (STTM format). The file should have two columns: "source" column name and "target" (display) column name.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">
            <!-- Upload section -->
            <div class="mb-6 w-75">
                <p class="text-body-1 mb-4">Upload Column Mappings</p>
                <v-text-field 
                    v-if="!loading"
                    class="mb-2" 
                    label="" 
                    v-model="fileName" 
                    @click="triggerFileInput()" 
                    placeholder="Upload CSV File" 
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
                <input type="file" ref="fileInput" accept=".csv" style="display: none" @change="handleFileUpload" />
            </div>

            <v-divider class="my-8"></v-divider>

            <!-- Show column mappings section -->
            <div class="mb-6">
                <v-row class="ma-0" align="center">
                    <v-col>
                        <p class="text-body-1 mb-4">Manage Column Mappings</p>
                    </v-col>
                    <v-col cols="auto">
                        <v-tooltip text="Download Column Mappings">
                            <template v-slot:activator="{ props: downloadProps }">
                                <v-btn class="download-btn" v-bind="downloadProps" @click="downloadMappings" variant="text">
                                    <v-icon>mdi-download-circle-outline</v-icon>
                                </v-btn>
                            </template>
                        </v-tooltip>
                    </v-col>
                </v-row>
                <v-table v-if="localMappings && localMappings.length > 0" class="border-sm compact-table" density="compact">
                    <thead>
                        <tr>
                            <th class="text-left compact-header">Source Column</th>
                            <th class="text-left compact-header">Display Name</th>
                            <th class="text-center compact-header" width="80">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(item, index) in localMappings" :key="index" class="compact-row">
                            <td class="text-wrap compact-cell">
                                <v-text-field 
                                    class="text-mapping" 
                                    v-model="item.source" 
                                    placeholder="Source column name" 
                                    hide-details 
                                    variant="text"
                                    density="compact"
                                />
                            </td>
                            <td class="text-wrap compact-cell">
                                <v-text-field 
                                    class="text-mapping" 
                                    v-model="item.target" 
                                    placeholder="Display column name" 
                                    hide-details 
                                    variant="text"
                                    density="compact"
                                />
                            </td>
                            <td class="text-center compact-cell">
                                <v-tooltip text="Delete mapping">
                                    <template v-slot:activator="{ props }">
                                        <v-btn 
                                            v-bind="props" 
                                            density="compact" 
                                            icon="mdi-trash-can" 
                                            size="x-small" 
                                            variant="plain" 
                                            @click="deleteMapping(index)"
                                        ></v-btn>
                                    </template>
                                </v-tooltip>
                            </td>
                        </tr>
                    </tbody>
                </v-table>

                <v-card v-else variant="outlined" class="pa-3 text-medium-emphasis">
                    No column mappings loaded yet.
                </v-card>

                <!-- Add new mapping button -->
                <v-btn 
                    class="mt-4" 
                    variant="text" 
                    prepend-icon="mdi-plus" 
                    @click="addNewMapping" 
                    size="small" 
                    density="comfortable"
                >
                    Add new mapping
                </v-btn>
            </div>

            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog" :disabled="loading">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveDialog" :disabled="loading">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
export default {
    name: 'DialogMapColumnHeaders',
    props: {
        columnMappings: {
            type: Array,
            default: () => []
        }
    },
    data() {
        return {
            isDialogOpen: false,
            fileName: '',
            localMappings: [],
            showValidationAlert: false,
            validationAlertText: '',
            loading: false
        };
    },
    methods: {
        openDialog() {
            this.fileName = '';
            this.localMappings = JSON.parse(JSON.stringify(this.columnMappings || []));
            this.showValidationAlert = false;
            this.validationAlertText = '';
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        saveDialog() {
            // Filter out entries with blank source columns before saving
            const filteredMappings = this.localMappings.filter(item =>
                item.source && item.source.trim().length > 0
            );

            this.$emit('mappings-saved', filteredMappings);
            this.isDialogOpen = false;
        },
        triggerFileInput() {
            if (this.loading) return;
            const fileInput = this.$refs.fileInput;
            if (fileInput) {
                fileInput.click();
            }
        },
        async handleFileUpload(event) {
            const file = event.target.files[0];
            if (!file || !file.name) return;

            this.loading = true;
            this.fileName = file.name;
            this.showValidationAlert = false;
            this.validationAlertText = '';

            try {
                const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));

                if (fileExtension !== '.csv') {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Please upload a CSV file';
                    this.localMappings = [];
                    return;
                }

                const content = await file.text();
                this.localMappings = this.parseCsvFile(content);

            } catch (err) {
                this.showValidationAlert = true;
                this.validationAlertText = err.message;
                this.localMappings = [];
            } finally {
                event.target.value = '';
                this.loading = false;
            }
        },
        parseCsvFile(content) {
            const mappings = [];
            const lines = content.split('\n');

            // Skip header row if it exists
            const startIndex = lines[0] && (lines[0].toLowerCase().includes('source') || lines[0].toLowerCase().includes('target')) ? 1 : 0;

            for (let i = startIndex; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue;

                // Parse CSV line handling quoted fields properly
                const parts = [];
                let current = '';
                let inQuotes = false;
                
                for (let j = 0; j < line.length; j++) {
                    const char = line[j];
                    
                    if (char === '"') {
                        inQuotes = !inQuotes;
                    } else if (char === ',' && !inQuotes) {
                        parts.push(current.trim());
                        current = '';
                    } else {
                        current += char;
                    }
                }
                // Push the last part
                if (current) {
                    parts.push(current.trim());
                }
                
                if (parts.length >= 2) {
                    // Remove surrounding quotes if present
                    const source = parts[0].replace(/^"|"$/g, '').trim();
                    const target = parts[1].replace(/^"|"$/g, '').trim();
                    
                    if (source && target) {
                        mappings.push({ source, target });
                    }
                } else if (parts.length === 1) {
                    throw new Error(`Invalid format at line ${i + 1}: Expected two columns (source, target)`);
                }
            }

            if (mappings.length === 0) {
                throw new Error('No valid mappings found in the CSV file');
            }

            return mappings;
        },
        addNewMapping() {
            this.localMappings.push({
                source: '',
                target: ''
            });
        },
        deleteMapping(index) {
            this.localMappings.splice(index, 1);
        },
        downloadMappings() {
            if (this.localMappings && this.localMappings.length > 0) {
                // Create CSV content
                let csvContent = 'Source Column,Display Name\n';
                this.localMappings.forEach(mapping => {
                    csvContent += `"${mapping.source}","${mapping.target}"\n`;
                });

                // Create blob and download
                const blob = new Blob([csvContent], { type: 'text/csv' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'column_mappings.csv';
                link.click();
                window.URL.revokeObjectURL(url);
            }
        }
    }
}
</script>

<style lang="scss" scoped>
.text-mapping {
    :deep(input) {
        font-size: 10pt !important;
        padding: 0 !important;
        margin: 0 !important;
        line-height: 1.2 !important;
    }
}
.download-btn {
    height: 40px;
    border: 1px solid;
    border-color: gray;
    font-size: 18px;
}
.compact-table {
    :deep(thead th) {
        padding: 6px 8px !important;
        font-size: 12px !important;
        height: 32px !important;
    }
    :deep(tbody td) {
        padding: 2px 8px !important;
        height: 36px !important;
    }
}
.compact-header {
    font-weight: 600 !important;
}
.compact-row {
    height: 36px !important;
}
.compact-cell {
    padding: 2px 8px !important;
}
</style>
