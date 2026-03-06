<template>
    <v-dialog v-model="isDialogOpen" max-width="1000px" persistent>
        <v-card class="pa-4">
            <v-card-title>
                <span class="text-h5">Manage Dashboard Tiles</span>
            </v-card-title>
            <v-card-subtitle class="mb-6 text-wrap">
                <span>Configure tiles to display summary statistics from your dashboard data</span>
            </v-card-subtitle>

            <v-card-text class="px-4 py-0">
                <!-- Existing Tiles List -->
                <div>
                    <v-card v-if="localTiles.length === 0 && editingIndex === null" variant="outlined" class="pa-3 text-medium-emphasis mb-2">
                        No tiles configured yet. Click "Add Tile" below to create your first tile.
                    </v-card>

                    <v-list v-if="localTiles.length > 0" class="border-sm-no-bottom pa-0 mb-2">
                        <v-list-item
                            v-for="(tile, index) in localTiles"
                            :key="index"
                            class="tile-item"
                            v-show="tile.title || editingIndex !== index"
                        >
                            <template v-slot:prepend>
                                <v-icon :color="tile.color">{{ tile.icon || 'mdi-chart-box' }}</v-icon>
                            </template>

                            <v-list-item-title>{{ tile.title || 'Untitled Tile' }}</v-list-item-title>
                            <v-list-item-subtitle>
                                {{ getMetricDescription(tile) }}
                            </v-list-item-subtitle>

                            <template v-slot:append>
                                <v-btn icon variant="text" size="small" @click="editTile(index)" class="mr-1">
                                    <v-icon size="small">mdi-pencil</v-icon>
                                </v-btn>
                                <v-btn icon variant="text" size="small" @click="deleteTile(index)">
                                    <v-icon size="small">mdi-delete</v-icon>
                                </v-btn>
                            </template>
                        </v-list-item>
                    </v-list>
                </div>

                <!-- Add Tile Button - Below the table, left-aligned -->
                <div v-if="editingIndex === null" class="mb-2">
                    <v-btn 
                        variant="text"
                        prepend-icon="mdi-plus"
                        @click="addNewTile"
                    >
                        Add Tile
                    </v-btn>
                </div>

                <!-- Divider above form (shown when editing) -->
                <v-divider v-if="editingIndex !== null" class="mt-6 mb-4"></v-divider>

                <!-- Tile Configuration Form (shown when editing) -->
                <div v-if="editingIndex !== null" class="mb-4" ref="tileEditor">
                    <p class="text-body-1 font-weight-medium mb-4">{{ editingIndex === localTiles.length - 1 && !localTiles[editingIndex].title ? 'Add New Tile' : 'Edit Tile' }}</p>
                    
                    <v-row>
                        <v-col cols="12">
                            <v-text-field
                                v-model="currentTile.title"
                                label="Tile Title"
                                placeholder="e.g., Reports Analyzed"
                                variant="outlined"
                                density="comfortable"
                                hide-details
                            ></v-text-field>
                        </v-col>

                        <v-col cols="12" md="6">
                            <v-select
                                v-model="currentTile.metric"
                                :items="metricOptions"
                                label="Metric Type"
                                variant="outlined"
                                density="comfortable"
                                hide-details
                                @update:modelValue="onMetricChange"
                            ></v-select>
                        </v-col>

                        <v-col cols="12" md="6">
                            <v-select
                                v-model="currentTile.sourceField"
                                :items="columnOptions"
                                label="Source Column"
                                variant="outlined"
                                density="comfortable"
                                hide-details
                                :disabled="currentTile.metric === 'count'"
                            ></v-select>
                        </v-col>

                        <v-col cols="12">
                            <v-select
                                v-model="currentTile.format"
                                :items="formatOptions"
                                label="Display Format"
                                variant="outlined"
                                density="comfortable"
                                hide-details
                            ></v-select>
                        </v-col>

                        <!-- Optional Filter -->
                        <v-col cols="12">
                            <v-expansion-panels variant="default">
                                <v-expansion-panel elevation="0" class="border-sm">
                                    <v-expansion-panel-title>
                                        <template v-slot:default>
                                            <v-icon start>mdi-filter</v-icon>
                                            Add Filter (Optional)
                                            <v-chip v-if="currentTile.filter && currentTile.filter.field" size="small" class="ml-3" color="success">
                                                Active
                                            </v-chip>
                                        </template>
                                    </v-expansion-panel-title>
                                    <v-expansion-panel-text>
                                        <v-row class="mb-0">
                                            <v-col cols="12" md="5">
                                                <v-select
                                                    v-model="currentTile.filter.field"
                                                    :items="columnOptions"
                                                    label="Field"
                                                    variant="outlined"
                                                    density="comfortable"
                                                    hide-details
                                                    clearable
                                                ></v-select>
                                            </v-col>
                                            <v-col cols="12" md="3">
                                                <v-select
                                                    v-model="currentTile.filter.operator"
                                                    :items="operatorOptions"
                                                    label="Operator"
                                                    variant="outlined"
                                                    density="comfortable"
                                                    hide-details
                                                ></v-select>
                                            </v-col>
                                            <v-col cols="12" md="4">
                                                <v-text-field
                                                    v-model="currentTile.filter.value"
                                                    label="Value"
                                                    variant="outlined"
                                                    density="comfortable"
                                                    hide-details
                                                    clearable
                                                    placeholder="Filter value"
                                                ></v-text-field>
                                            </v-col>
                                        </v-row>
                                    </v-expansion-panel-text>
                                </v-expansion-panel>
                            </v-expansion-panels>
                        </v-col>

                        <!-- Appearance -->
                        <v-col cols="12" md="6">
                            <v-select
                                v-model="currentTile.icon"
                                :items="iconOptions"
                                label="Icon"
                                variant="outlined"
                                density="comfortable"
                                hide-details
                            >
                                <template v-slot:item="{ props, item }">
                                    <v-list-item v-bind="props">
                                        <template v-slot:prepend>
                                            <v-icon>{{ item.value }}</v-icon>
                                        </template>
                                    </v-list-item>
                                </template>
                                <template v-slot:selection="{ item }">
                                    <v-icon class="mr-2">{{ item.value }}</v-icon>
                                    {{ item.title }}
                                </template>
                            </v-select>
                        </v-col>

                        <v-col cols="12" md="6">
                            <v-select
                                v-model="currentTile.color"
                                :items="colorOptions"
                                label="Color"
                                variant="outlined"
                                density="comfortable"
                                hide-details
                            >
                                <template v-slot:item="{ props, item }">
                                    <v-list-item v-bind="props">
                                        <template v-slot:prepend>
                                            <v-icon :color="item.value">mdi-circle</v-icon>
                                        </template>
                                    </v-list-item>
                                </template>
                            </v-select>
                        </v-col>
                    </v-row>

                    <div class="d-flex mt-4">
                        <v-btn variant="text" @click="cancelEdit" class="mr-2">Cancel</v-btn>
                        <v-btn variant="text" @click="saveTileEdit" :disabled="!isTileValid">Save Tile</v-btn>
                    </div>
                </div>

                <!-- Divider below form (shown when editing) -->
                <v-divider v-if="editingIndex !== null" class="mb-2"></v-divider>
            </v-card-text>

            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDialog">Close</v-btn>
                <v-btn variant="text" @click="saveAllTiles">Save</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
export default {
    name: 'DialogManageTiles',
    props: {
        tiles: {
            type: Array,
            default: () => []
        },
        availableColumns: {
            type: Array,
            default: () => []
        }
    },
    data() {
        return {
            isDialogOpen: false,
            localTiles: [],
            editingIndex: null,
            currentTile: this.getEmptyTile(),
            metricOptions: [
                { title: 'Count Rows', value: 'count' },
                { title: 'Sum', value: 'sum' },
                { title: 'Average', value: 'average' },
                { title: 'Distinct Count', value: 'distinct_count' },
                { title: 'Minimum', value: 'min' },
                { title: 'Maximum', value: 'max' }
            ],
            formatOptions: [
                { title: 'Number', value: 'number' },
                { title: 'Percentage', value: 'percentage' },
                { title: 'Currency', value: 'currency' }
            ],
            operatorOptions: [
                { title: 'Equals', value: 'equals' },
                { title: 'Not Equals', value: 'not_equals' },
                { title: 'Contains', value: 'contains' },
                { title: 'Greater Than', value: 'greater_than' },
                { title: 'Less Than', value: 'less_than' },
                { title: 'Greater or Equal', value: 'greater_or_equal' },
                { title: 'Less or Equal', value: 'less_or_equal' }
            ],
            iconOptions: [
                { title: 'Chart Box', value: 'mdi-chart-box' },
                { title: 'Counter', value: 'mdi-counter' },
                { title: 'File Chart', value: 'mdi-file-chart' },
                { title: 'Poll', value: 'mdi-poll' },
                { title: 'Chart Bar', value: 'mdi-chart-bar' },
                { title: 'Check Circle', value: 'mdi-check-circle' },
                { title: 'Star', value: 'mdi-star' },
                { title: 'Speedometer', value: 'mdi-speedometer' },
                { title: 'Trending Up', value: 'mdi-trending-up' },
                { title: 'Finance', value: 'mdi-finance' }
            ],
            colorOptions: [
                { title: 'Blue', value: 'blue' },
                { title: 'Teal', value: 'teal' },
                { title: 'Green', value: 'green' },
                { title: 'Orange', value: 'orange' },
                { title: 'Purple', value: 'purple' },
                { title: 'Red', value: 'red' },
                { title: 'Grey', value: 'grey' }
            ]
        };
    },
    computed: {
        columnOptions() {
            return this.availableColumns.map(col => ({
                title: col.title,
                value: col.value
            }));
        },
        isTileValid() {
            if (!this.currentTile.title) return false;
            if (!this.currentTile.metric) return false;
            if (this.currentTile.metric !== 'count' && !this.currentTile.sourceField) return false;
            return true;
        }
    },
    watch: {
        tiles: {
            immediate: true,
            handler(newTiles) {
                this.localTiles = newTiles ? JSON.parse(JSON.stringify(newTiles)) : [];
            }
        }
    },
    methods: {
        openDialog() {
            this.localTiles = this.tiles ? JSON.parse(JSON.stringify(this.tiles)) : [];
            this.editingIndex = null;
            this.currentTile = this.getEmptyTile();
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
            this.editingIndex = null;
            this.currentTile = this.getEmptyTile();
        },
        getEmptyTile() {
            return {
                title: '',
                metric: 'count',
                sourceField: '',
                filter: {
                    field: '',
                    operator: 'equals',
                    value: ''
                },
                format: 'number',
                icon: 'mdi-chart-box',
                color: 'blue'
            };
        },
        addNewTile() {
            // If already editing, cancel that edit first
            if (this.editingIndex !== null) {
                this.cancelEdit();
            }
            
            this.currentTile = this.getEmptyTile();
            this.localTiles.push(JSON.parse(JSON.stringify(this.currentTile)));
            this.editingIndex = this.localTiles.length - 1;
            
            // Scroll to the editor form
            this.$nextTick(() => {
                if (this.$refs.tileEditor) {
                    this.$refs.tileEditor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            });
        },
        editTile(index) {
            this.editingIndex = index;
            this.currentTile = JSON.parse(JSON.stringify(this.localTiles[index]));
            
            // Ensure filter object exists
            if (!this.currentTile.filter) {
                this.currentTile.filter = {
                    field: '',
                    operator: 'equals',
                    value: ''
                };
            }
            
            // Scroll to the editor form
            this.$nextTick(() => {
                if (this.$refs.tileEditor) {
                    this.$refs.tileEditor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            });
        },
        deleteTile(index) {
            if (confirm('Are you sure you want to delete this tile?')) {
                this.localTiles.splice(index, 1);
                if (this.editingIndex === index) {
                    this.editingIndex = null;
                    this.currentTile = this.getEmptyTile();
                }
            }
        },
        saveTileEdit() {
            if (!this.isTileValid) return;
            
            // Clean up filter if not fully configured
            if (!this.currentTile.filter.field) {
                this.currentTile.filter = null;
            }
            
            this.localTiles[this.editingIndex] = JSON.parse(JSON.stringify(this.currentTile));
            this.editingIndex = null;
            this.currentTile = this.getEmptyTile();
        },
        cancelEdit() {
            // If it was a new tile that wasn't saved, remove it
            if (this.editingIndex === this.localTiles.length - 1 && !this.localTiles[this.editingIndex].title) {
                this.localTiles.pop();
            }
            this.editingIndex = null;
            this.currentTile = this.getEmptyTile();
        },
        saveAllTiles() {
            // Emit the tiles to parent
            this.$emit('tiles-saved', this.localTiles);
            this.closeDialog();
        },
        onMetricChange() {
            // If metric is 'count', clear sourceField as it's not needed
            if (this.currentTile.metric === 'count') {
                this.currentTile.sourceField = '';
            }
        },
        getMetricDescription(tile) {
            const metricLabel = this.metricOptions.find(m => m.value === tile.metric)?.title || tile.metric;
            let desc = metricLabel;
            
            if (tile.sourceField && tile.metric !== 'count') {
                desc += ` of ${tile.sourceField}`;
            }
            
            if (tile.filter && tile.filter.field) {
                desc += ` (filtered)`;
            }
            
            return desc;
        }
    }
};
</script>

<style scoped>
.tile-item {
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.border-sm {
    border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-radius: 4px;
}

.border-sm-no-bottom {
    border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-bottom: none;
    border-radius: 4px 4px 0 0;
}
</style>
