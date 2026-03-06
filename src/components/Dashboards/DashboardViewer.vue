<template>
    <div class="pa-0">
        <!-- Header -->
        <v-card-title class="px-0 pt-0 pb-2">
            <div class="d-flex justify-space-between align-center" style="width: 100%">
                <div class="d-flex align-center">
                    <v-btn icon variant="text" @click="$emit('close')" class="mr-2">
                        <v-icon>mdi-arrow-left</v-icon>
                    </v-btn>
                    <span class="text-h5">{{ dashboard.dashboardName }}</span>
                </div>
            </div>
        </v-card-title>

        <v-card-subtitle v-if="dashboard.description" class="px-0 mb-4">
            {{ dashboard.description }}
        </v-card-subtitle>

        <!-- Toolbar with buttons -->
        <v-card class="mx-4 mb-4" variant="text">
            <v-row align="center">
                <v-col cols="auto" class="py-4">
                    <v-tooltip text="Refresh Dashboard">
                        <template v-slot:activator="{ props }">
                            <v-btn
                                v-bind="props"
                                @click="$emit('refresh')"
                                :loading="loading"
                                class="mr-4"
                                variant="tonal"
                            >
                                <v-icon>mdi-refresh</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <v-tooltip text="Map Column Headers">
                        <template v-slot:activator="{ props }">
                            <v-btn
                                v-bind="props"
                                @click="openMapColumnsDialog"
                                class="mr-4"
                                variant="tonal"
                            >
                                <v-icon>mdi-table-column</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <v-tooltip text="Manage Tiles">
                        <template v-slot:activator="{ props }">
                            <v-btn
                                v-bind="props"
                                @click="openManageTilesDialog"
                                class="mr-4"
                                variant="tonal"
                            >
                                <v-icon>mdi-view-dashboard</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <v-tooltip text="Export Dashboard">
                        <template v-slot:activator="{ props }">
                            <v-btn
                                v-bind="props"
                                @click="exportDashboard"
                                class="mr-4"
                                variant="tonal"
                            >
                                <v-icon>mdi-download</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <v-tooltip text="Configure Dashboard Settings">
                        <template v-slot:activator="{ props }">
                            <v-btn
                                v-bind="props"
                                @click="$emit('configure', dashboard)"
                                class="mr-4"
                                variant="tonal"
                            >
                                <v-icon>mdi-cog</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>
                </v-col>
            </v-row>
        </v-card>

        <v-card-text class="px-0 py-2">
            <!-- Loading Skeleton -->
            <div v-if="loading">
                <v-skeleton-loader
                    type="table-heading, table-row-divider@3, table-tfoot"
                    class="border-sm mb-4"
                ></v-skeleton-loader>
            </div>

            <!-- Results Info and Filter -->
            <div v-else-if="results">
                <div class="mb-6 d-flex align-center justify-space-between">
                    <v-text-field
                        v-model="searchFilter"
                        label="Filter Results"
                        prepend-inner-icon="mdi-magnify"
                        variant="outlined" 
                        hide-details 
                        single-line 
                        clearable 
                        density="compact"
                        style="max-width: 500px;"
                    ></v-text-field>
                    <div>
                        <v-chip color="success" size="small" class="mr-2">
                            <v-icon size="small" start>mdi-check-circle</v-icon>
                            {{ filteredResults.length }} / {{ results.rowCount }} rows
                        </v-chip>
                        <v-chip color="info" size="small">
                            <v-icon size="small" start>mdi-table</v-icon>
                            {{ resultHeaders.length }} columns
                        </v-chip>
                    </div>
                </div>

                <!-- Dashboard Tiles -->
                <div v-if="tiles && tiles.length > 0" class="mb-4">
                    <div class="tiles-container">
                        <div 
                            v-for="(tile, index) in tiles" 
                            :key="index"
                            class="tile-wrapper"
                        >
                            <v-tooltip :text="tile.title" location="top">
                                <template v-slot:activator="{ props }">
                                    <v-card v-bind="props" class="tile-card" :color="tile.color" variant="tonal">
                                        <v-card-text class="pa-3 pb-3">
                                            <div class="d-flex align-center mb-2">
                                                <v-icon :color="tile.color" class="mr-2" size="small">{{ tile.icon || 'mdi-chart-box' }}</v-icon>
                                                <span class="text-caption text-uppercase tile-title">{{ tile.title }}</span>
                                            </div>
                                            <div class="text-h5 font-weight-bold">
                                                {{ formatTileValue(calculateTileValue(tile), tile.format) }}
                                            </div>
                                        </v-card-text>
                                    </v-card>
                                </template>
                            </v-tooltip>
                        </div>
                    </div>
                </div>

                <!-- Error Display -->
                <v-alert 
                    v-if="error" 
                    type="error" 
                    density="compact" 
                    closable 
                    @click:close="$emit('clear-error')"
                    class="mb-4"
                >
                    {{ error }}
                </v-alert>

                <!-- Results Table -->
                <v-card 
                    v-if="filteredResults.length > 0" 
                    class="pa-0 mb-4 border-sm" 
                    variant="plain"
                >
                    <div class="px-4 pt-2">
                        <v-data-table
                            :headers="resultHeaders"
                            :items="filteredResults"
                            :items-per-page="15"
                        >
                            <template v-for="header in resultHeaders" v-slot:[`item.${header.value}`]="{ item }">
                                <span v-if="isUrlColumn(header.value)" :key="`${header.value}-link`">
                                    <v-chip 
                                        v-if="isS3Link(item[header.value])"
                                        @click="handleS3LinkClick(item[header.value])"
                                        size="small"
                                        :disabled="loadingS3Links[item[header.value]]"
                                        class="cursor-pointer"
                                    >
                                        <v-progress-circular 
                                            v-if="loadingS3Links[item[header.value]]" 
                                            size="12" 
                                            width="2" 
                                            indeterminate 
                                            class="mr-1"
                                        ></v-progress-circular>
                                        <v-icon v-else start size="small">mdi-open-in-new</v-icon>
                                        Open
                                    </v-chip>
                                    <v-chip 
                                        v-else
                                        @click="handleExternalLink(item[header.value])"
                                        size="small"
                                        class="cursor-pointer"
                                    >
                                        <v-icon start size="small">mdi-open-in-new</v-icon>
                                        Open
                                    </v-chip>
                                </span>
                                <span v-else :key="`${header.value}-text`">{{ formatCellValue(item[header.value]) }}</span>
                            </template>
                        </v-data-table>
                    </div>
                </v-card>

                <!-- No Results After Filter -->
                <v-alert v-else-if="searchFilter" type="info" density="compact" class="mb-4">
                    No results match your filter criteria.
                </v-alert>

                <!-- No Results from Query -->
                <v-alert v-else type="info" density="compact" class="mb-4">
                    No data returned from query.
                </v-alert>
            </div>

            <!-- Initial State -->
            <div v-else class="text-center pa-8 text-medium-emphasis no-data-msg">
                Click "Refresh" to execute the dashboard query.
            </div>
        </v-card-text>

        <!-- Success Alert -->
        <v-alert 
            v-if="showSuccessAlert" 
            class="mx-0 mb-4" 
            density="compact" 
            :text="successAlertText" 
            type="success"
            closable
            @click:close="showSuccessAlert = false"
        ></v-alert>

        <!-- Column Mapping Dialog -->
        <DialogMapColumnHeaders 
            ref="mapColumnsDialog" 
            :columnMappings="columnMappings"
            @mappings-saved="handleMappingsSaved" 
        />

        <!-- Manage Tiles Dialog -->
        <DialogManageTiles
            ref="manageTilesDialog"
            :tiles="tiles"
            :availableColumns="resultHeaders"
            @tiles-saved="handleTilesSaved"
        />
    </div>
</template>

<script>
import klcService from '@/klcService';
import DialogMapColumnHeaders from '@/components/Dialogs/DialogMapColumnHeaders';
import DialogManageTiles from '@/components/Dialogs/DialogManageTiles';
import store from '@/store';

export default {
    name: 'DashboardViewer',
    components: {
        DialogMapColumnHeaders,
        DialogManageTiles
    },
    props: {
        dashboard: {
            type: Object,
            required: true
        },
        results: {
            type: Object,
            default: null
        },
        loading: {
            type: Boolean,
            default: false
        },
        error: {
            type: String,
            default: null
        }
    },
    data() {
        return {
            columnMappings: [],
            tiles: [],
            showSuccessAlert: false,
            successAlertText: '',
            searchFilter: '',
            loadingS3Links: {}
        };
    },
    watch: {
        // Watch for dashboard changes to reload column mappings and tiles
        'dashboard.dashboardId': {
            immediate: true,
            handler() {
                this.loadColumnMappings();
                this.loadTiles();
                this.searchFilter = ''; // Clear filter when switching dashboards
            }
        },
        // Clear filter when results change
        'results': {
            handler() {
                this.searchFilter = '';
            }
        }
    },
    mounted() {
        this.loadColumnMappings();
    },
    computed: {
        resultHeaders() {
            if (this.results && this.results.data.length > 0) {
                return Object.keys(this.results.data[0]).map(key => {
                    // Check if there's a mapping for this column
                    const mapping = this.columnMappings.find(m => m.source === key);
                    const displayTitle = mapping ? mapping.target : key;
                    
                    return {
                        title: displayTitle,
                        value: key,
                        sortable: true
                    };
                });
            }
            return [];
        },
        filteredResults() {
            if (!this.results || !this.results.data) {
                return [];
            }

            if (!this.searchFilter || this.searchFilter.trim() === '') {
                return this.results.data;
            }

            const searchLower = this.searchFilter.toLowerCase();
            return this.results.data.filter(row => {
                // Search across all columns in the row
                return Object.values(row).some(value => {
                    if (value === null || value === undefined) return false;
                    return String(value).toLowerCase().includes(searchLower);
                });
            });
        }
    },
    methods: {
        isUrlColumn(columnName) {
            const urlPatterns = ['href', 'url', 'link'];
            return urlPatterns.some(pattern => columnName.toLowerCase().includes(pattern));
        },
        formatCellValue(value) {
            if (value === null || value === undefined) return '-';
            if (typeof value === 'object') return JSON.stringify(value);
            return String(value);
        },
        openMapColumnsDialog() {
            const childComponent = this.$refs.mapColumnsDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        },
        async handleMappingsSaved(mappings) {
            this.columnMappings = mappings;
            
            // Save mappings to backend
            await this.saveColumnMappingsToBackend(mappings);
        },
        async saveColumnMappingsToBackend(mappings) {
            try {
                // Update dashboard with new column mappings
                const updatedDashboard = {
                    ...this.dashboard,
                    columnMappings: mappings
                };
                
                const result = await klcService.updateDashboard(
                    this.dashboard.dashboardId,
                    updatedDashboard
                );
                
                if (result.success) {
                    this.$emit('mappings-updated', mappings);
                } else {
                    throw new Error(result.error?.response?.data?.error || 'Failed to save mappings');
                }
            } catch (error) {
                console.error('Error saving column mappings:', error);
            }
        },
        loadColumnMappings() {
            // Load existing column mappings from dashboard
            if (this.dashboard && this.dashboard.columnMappings) {
                this.columnMappings = Array.isArray(this.dashboard.columnMappings) 
                    ? [...this.dashboard.columnMappings] 
                    : [];
            } else {
                this.columnMappings = [];
            }
        },
        openManageTilesDialog() {
            const childComponent = this.$refs.manageTilesDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        },
        async handleTilesSaved(tiles) {
            this.tiles = tiles;
            
            // Save tiles to backend
            await this.saveTilesToBackend(tiles);
        },
        async saveTilesToBackend(tiles) {
            try {
                // Update dashboard with new tiles
                const updatedDashboard = {
                    ...this.dashboard,
                    tiles: tiles
                };
                
                const result = await klcService.updateDashboard(
                    this.dashboard.dashboardId,
                    updatedDashboard
                );
                
                if (result.success) {
                    this.$emit('tiles-updated', tiles);
                } else {
                    throw new Error(result.error?.response?.data?.error || 'Failed to save tiles');
                }
            } catch (error) {
                console.error('Error saving tiles:', error);
            }
        },
        loadTiles() {
            // Load existing tiles from dashboard
            if (this.dashboard && this.dashboard.tiles) {
                this.tiles = Array.isArray(this.dashboard.tiles) 
                    ? [...this.dashboard.tiles] 
                    : [];
            } else {
                this.tiles = [];
            }
        },
        calculateTileValue(tile) {
            if (!this.filteredResults || this.filteredResults.length === 0) {
                return 0;
            }

            // Apply tile-specific filter if configured
            let dataToCalculate = this.filteredResults;
            if (tile.filter && tile.filter.field && tile.filter.value) {
                dataToCalculate = this.filterDataForTile(this.filteredResults, tile.filter);
            }

            // Calculate based on metric type
            switch (tile.metric) {
                case 'count':
                    return dataToCalculate.length;
                
                case 'sum':
                    return this.calculateSum(dataToCalculate, tile.sourceField);
                
                case 'average':
                    return this.calculateAverage(dataToCalculate, tile.sourceField);
                
                case 'distinct_count':
                    return this.calculateDistinctCount(dataToCalculate, tile.sourceField);
                
                case 'min':
                    return this.calculateMin(dataToCalculate, tile.sourceField);
                
                case 'max':
                    return this.calculateMax(dataToCalculate, tile.sourceField);
                
                default:
                    return 0;
            }
        },
        filterDataForTile(data, filter) {
            return data.filter(row => {
                const fieldValue = row[filter.field];
                const filterValue = filter.value;
                
                switch (filter.operator) {
                    case 'equals':
                        return String(fieldValue) === String(filterValue);
                    case 'not_equals':
                        return String(fieldValue) !== String(filterValue);
                    case 'contains':
                        return String(fieldValue).toLowerCase().includes(String(filterValue).toLowerCase());
                    case 'greater_than':
                        return Number(fieldValue) > Number(filterValue);
                    case 'less_than':
                        return Number(fieldValue) < Number(filterValue);
                    case 'greater_or_equal':
                        return Number(fieldValue) >= Number(filterValue);
                    case 'less_or_equal':
                        return Number(fieldValue) <= Number(filterValue);
                    default:
                        return true;
                }
            });
        },
        calculateSum(data, field) {
            return data.reduce((sum, row) => {
                const value = Number(row[field]);
                return sum + (isNaN(value) ? 0 : value);
            }, 0);
        },
        calculateAverage(data, field) {
            if (data.length === 0) return 0;
            const sum = this.calculateSum(data, field);
            return sum / data.length;
        },
        calculateDistinctCount(data, field) {
            const uniqueValues = new Set(data.map(row => row[field]));
            return uniqueValues.size;
        },
        calculateMin(data, field) {
            if (data.length === 0) return 0;
            const values = data.map(row => Number(row[field])).filter(v => !isNaN(v));
            return values.length > 0 ? Math.min(...values) : 0;
        },
        calculateMax(data, field) {
            if (data.length === 0) return 0;
            const values = data.map(row => Number(row[field])).filter(v => !isNaN(v));
            return values.length > 0 ? Math.max(...values) : 0;
        },
        formatTileValue(value, format) {
            switch (format) {
                case 'percentage':
                    return `${(value * 100).toFixed(1)}%`;
                case 'currency':
                    return new Intl.NumberFormat('en-US', {
                        style: 'currency',
                        currency: 'USD'
                    }).format(value);
                case 'number':
                default:
                    // Format with commas for thousands
                    return new Intl.NumberFormat('en-US', {
                        maximumFractionDigits: 2
                    }).format(value);
            }
        },
        displaySuccessAlert(message) {
            this.successAlertText = message;
            this.showSuccessAlert = true;
            setTimeout(() => {
                this.showSuccessAlert = false;
            }, 3000);
        },
        isS3Link(value) {
            if (!value || typeof value !== 'string') return false;
            return value.startsWith('s3://');
        },
        async handleS3LinkClick(s3Path) {
            // Show loading state for this specific link
            this.loadingS3Links[s3Path] = true;
            
            try {
                // Get credentials name from dashboard config if available
                const credentialsName = this.dashboard?.config?.credentials || null;
                
                // Call backend to download S3 file
                const result = await klcService.downloadS3File(s3Path, credentialsName);
                
                if (result.success) {
                    // Append CSRF token to download URL and open in new tab
                    const csrfToken = store.state.csrfToken;
                    const urlWithToken = `${result.downloadUrl}&csrfToken=${csrfToken}`;
                    window.open(urlWithToken, '_blank');
                } else {
                    console.error('Failed to download S3 file:', result.error);
                    alert(`Failed to download file: ${result.error}`);
                }
            } catch (error) {
                console.error('Error handling S3 link:', error);
                alert('Failed to download file from S3');
            } finally {
                // Remove loading state
                delete this.loadingS3Links[s3Path];
            }
        },
        handleExternalLink(url) {
            if (url) {
                window.open(url, '_blank', 'noopener,noreferrer');
            }
        },
        exportDashboard() {
            // Create a clean copy of the dashboard for export
            const exportData = {
                dashboardName: this.dashboard.dashboardName,
                description: this.dashboard.description,
                dataSource: this.dashboard.dataSource,
                config: this.dashboard.config,
                columnMappings: this.dashboard.columnMappings || [],
                tiles: this.dashboard.tiles || []
            };

            // Convert to JSON string
            const jsonString = JSON.stringify(exportData, null, 2);
            
            // Create blob and download
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${this.dashboard.dashboardName.replace(/[^a-z0-9]/gi, '_')}_dashboard.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            
            this.displaySuccessAlert('Dashboard exported successfully');
        }
    }
}
</script>

<style lang="scss" scoped>
:deep(.v-field__input) {
    padding: 4px;
    min-height: 32px;
    font-size: 14px;
}

:deep(.v-data-table) {
    font-size: 14px;
}

:deep(.v-input--density-compact) {
    --v-input-padding-top: 8px;
}

.no-data-msg {
    font-size: 14px;
}

.link-loading {
    opacity: 0.6;
    cursor: wait !important;
}

.cursor-pointer {
    cursor: pointer;
}

.dashboard-link {
    color: inherit !important;
}

.tiles-container {
    display: flex;
    flex-wrap: nowrap;
    gap: 12px;
    overflow-x: auto;
}

.tile-wrapper {
    flex: 1 1 0;
    min-width: 150px;
    max-width: 400px;
}

.tile-card {
    height: 100%;
    transition: transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out;
}

.tile-card .v-card-text {
    display: flex;
    flex-direction: column;
}

.tile-title {
    line-height: 1.3;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
}

.tile-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}
</style>
