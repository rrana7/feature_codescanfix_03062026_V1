<template>
<v-dialog v-model="isDialogOpen" max-width="95%">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Transform Source Data Columns</span>
        </v-card-title>
        <v-card-subtitle class="mb-4">
            <span>Note: must select at least one column.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">
            <div v-if="sourceDataColumns.length > 0" class="px-2 pt-0 pb-4">
                <v-row>
                    <v-col cols="6">
                        <v-text-field v-model="search" label="Search" prepend-inner-icon="mdi-magnify" variant="outlined" hide-details single-line clearable density="compact"></v-text-field>
                    </v-col>
                    <v-col cols="6" class="d-flex justify-end align-center">
                        <v-switch v-model="showSelectedOnly" label="Show selected only" hide-details density="compact" color="primary" class="pr-6"></v-switch>
                        <v-switch v-model="showUpdatedOnly" label="Show updated only" hide-details density="compact" color="primary"></v-switch>
                    </v-col>
                </v-row>
            </div>
            <v-card class="pa-0 mb-4 border-sm" variant="plain">
                <div v-if="sourceDataColumns.length > 0" class="px-4 pt-2">
                    <v-data-table :headers="headers" :items="filteredColumns" :items-per-page="itemsPerPage" v-model:page="currentPage" density="compact">
                        <template v-slot:item="{ item }">
                            <tr>
                                <td>
                                    <v-checkbox v-model="item.include" :input-value="item.include" hide-details></v-checkbox>
                                </td>
                                <td>
                                    <v-select label="" v-model="item.dataType" placeholder="N/A" :items="allowableDataTypes" variant="text" hide-details clearable></v-select>
                                </td>
                                <td>
                                    <v-text-field v-model="item.dataLength" :placeholder="item.dataType === 'string' || item.dataType === 'numeric' ? '0' : 'N/A'" :disabled="item.dataType !== 'string' && item.dataType !== 'numeric'" hide-details variant="text" />
                                </td>
                                <td>
                                    <v-text-field v-model="item.dataPrecision" :placeholder="item.dataType === 'numeric' ? '0' : 'N/A'" :disabled="item.dataType !== 'numeric'" hide-details variant="text" />
                                </td>
                                <td>
                                    <v-text-field v-model="item.source" readonly hide-details variant="text" />
                                </td>
                                <td>
                                    <v-text-field v-model="item.target" placeholder="Enter updated column name" hide-details clearable variant="text" />
                                </td>
                                <td>
                                    <v-text-field v-model="item.transform" placeholder="Enter column transform logic" hide-details clearable variant="text" />
                                </td>
                            </tr>
                        </template>
                        <template v-slot:no-data>
                            No source data columns found.
                        </template>
                    </v-data-table>
                </div>
                <div v-if="sourceDataColumns.length === 0" class="pa-4 no-data-msg">
                    No source data columns found. Please confirm a source node is connected and run.
                </div>
            </v-card>
            <v-btn class="mb-4" v-if="sourceDataColumns.length > 0" variant="plain" density="comfortable" size="small" prepend-icon="mdi-plus" @click="addNewColumn">Add new column</v-btn>
            <v-alert class="mb-2" v-if="mapColumnsValidation" density="compact" :text="mapColumnsValidationText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeMapColumnsDialog">Cancel</v-btn>
            <v-btn variant="text" @click="saveMapColumnsDialog">Save</v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import allowableDataTypes from '@/data/allowableDataTypes.json';
import { getLastSegment } from '@/js/dataValidationFunctions.js';

export default {
    name: 'DialogAddDataFlow',
    props: {
        nodeProps: Object
    },
    data() {
        return {
            allowableDataTypes,
            isDialogOpen: false,
            sourceDataColumns: [],
            mapColumnsValidation: false,
            mapColumnsValidationText: '',
            itemsPerPage: 10,
            currentPage: 1,
            search: '',
            showSelectedOnly: false,
            showUpdatedOnly: false,
            headers: [
                {
                    title: 'Select',
                    key: 'select',
                    width: '5%'
                },
                {
                    title: 'Data Type',
                    key: 'dataType',
                    width: '10%'
                },
                {
                    title: 'Data Length',
                    key: 'dataLength',
                    width: '10%'
                },
                {
                    title: 'Data Precision',
                    key: 'dataPrecision',
                    width: '10%'
                },
                {
                    title: 'Original Name',
                    key: 'source',
                    width: '15%'
                },
                {
                    title: 'Updated Name',
                    key: 'target',
                    width: '15%'
                },
                {
                    title: 'Transform Logic',
                    key: 'transform',
                    width: '35%'
                },
            ],
        };
    },
    computed: {
        filteredColumns() {
            let filtered = [...this.sourceDataColumns];

            // Apply selected-only filter if enabled
            if (this.showSelectedOnly) {
                filtered = filtered.filter(column => column.include);
            }

            // Apply updated-only filter if enabled
            if (this.showUpdatedOnly) {
                filtered = filtered.filter(column => {
                    const hasDataType = !!column.dataType;
                    const hasTransform = !!column.transform;
                    const hasNameChange = column.source !== column.target && column.target !== '';
                    const hasDataLength = !!column.dataLength;
                    const hasDataPrecision = !!column.dataPrecision;

                    return hasDataType || hasTransform || hasNameChange || hasDataLength || hasDataPrecision;
                });
            }

            // Apply search filter if search text exists
            if (this.search) {
                const searchText = this.search.toLowerCase();
                filtered = filtered.filter(column => {
                    return (
                        (column.source && column.source.toLowerCase().includes(searchText)) ||
                        (column.target && column.target.toLowerCase().includes(searchText)) ||
                        (column.dataType && column.dataType.toLowerCase().includes(searchText)) ||
                        (column.transform && column.transform.toLowerCase().includes(searchText))
                    );
                });
            }

            return filtered;
        }
    },
    methods: {
        openMapColumnsDialog() {
            this.getSourceDataColumns();
            this.mapColumnsValidation = false;
            this.isDialogOpen = true;
        },
        closeMapColumnsDialog() {
            this.isDialogOpen = false;
        },
        async saveMapColumnsDialog() {
            // Check for incomplete new columns
            const newColumns = this.sourceDataColumns.filter((x) => x.include && !x.existing && (!x.target || !x.transform));
            if (newColumns.length > 0) {
                this.mapColumnsValidationText = 'New columns must be given a name and transform logic. Please add or unselect the column.';
                this.mapColumnsValidation = true;
                return;
            }

            // Check that at least 1 column selected
            const includedColumns = this.sourceDataColumns.filter((x) => x.include);
            if (includedColumns === 0) {
                this.mapColumnsValidationText = 'No columns have been selected.';
                this.mapColumnsValidation = true;
                return
            }

            // Check that all column names are unique
            const uniqueColumns = new Set(includedColumns.map((x) => String(x.target || x.source).toLowerCase().trim()));
            if (includedColumns.length !== uniqueColumns.size) {
                this.mapColumnsValidationText = 'Column names must be unique.';
                this.mapColumnsValidation = true;
                return;
            }

            // If all checks passed, save mapping
            this.isDialogOpen = false;
            this.nodeProps.columnMapping = this.sourceDataColumns.filter((x) => x.existing || (x.include && x.target && x.transform));
        },
        addNewColumn() {
            this.sourceDataColumns.push({
                include: true,
                source: '-',
                target: '',
                dataType: null,
                dataLength: '',
                dataPrecision: '',
                transform: '',
                existing: false
            });

            this.$nextTick(() => {
                this.currentPage = Math.ceil(this.filteredColumns.length / this.itemsPerPage);
            });
        },
        getSourceDataColumns() {
            const columnMapping = this.nodeProps.columnMapping || [];
            const hasExisting = columnMapping.length > 0;
            const sourceName = this.nodeProps.sourceName;
            
            // Get input node columns if source node exists
            let inputColumns = [];
            if (sourceName) {
                const nodeId = sourceName.id;
                inputColumns = this.$store.getters.getExecutionResultColumns(nodeId);
            }
            const hasInputs = inputColumns.length > 0;

            // Create a map of existing column mappings for quick lookup
            const existingMappings = new Map();
            columnMapping.forEach(mapping => {
                existingMappings.set(mapping.source, mapping);
            });

            // Process input columns
            const processedColumns = inputColumns.map(inputCol => {
                if (existingMappings.has(inputCol)) {
                    // If column exists in mapping, use existing configuration
                    return existingMappings.get(inputCol);
                } else {
                    // If new column from input:
                    // - For NEW transforms (no existing mapping): select by default (helps Alteryx conversions)
                    // - For EXISTING transforms (has existing mapping): don't auto-select (preserves user's intent)
                    return {
                        include: !hasExisting, // Only auto-select for new transforms
                        source: inputCol,
                        target: getLastSegment(inputCol, '.'),
                        dataType: null,
                        dataLength: '',
                        dataPrecision: '',
                        transform: '',
                        existing: true
                    };
                }
            });

            // Find columns in existing mapping that aren't in input columns
            // These are likely calculated/transformed columns (orphaned columns)
            const inputColSet = new Set(inputColumns);
            const additionalColumns = columnMapping.filter(mapping => {
                return !inputColSet.has(mapping.source);
            }).map(mapping => ({
                ...mapping,
                // Keep original include state for orphan columns to preserve existing behavior
                source: hasInputs ? '-' : mapping.source,
                dataType: mapping.dataType || null, // Keep existing dataType or null if not set
                existing: hasInputs ? false : (mapping.source && mapping.source !== '-')
            }));

            // Combine both arrays
            this.sourceDataColumns = [...processedColumns, ...additionalColumns];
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

:deep(.v-checkbox-btn) {
    min-height: 32px;
}

:deep(.v-switch) {
    margin-right: 8px;
}

:deep(.v-input--density-compact) {
    --v-input-padding-top: 8px;
}

.no-data-msg {
    font-size: 14px;
}
</style>
