<template>
    <v-container fluid class="pt-4 px-4 pb-2 datastore-container">
        <v-row>
            <v-col>
                <!-- Page Header -->
                <div v-if="!showCreateForm && !showImportForm && dataStores.length > 0">
                    <h1 class="text-h4 mb-2">Data Stores</h1>
                    <p class="text-body-1 text-grey mb-8">Create and manage data stores with semantic search capabilities. Upload files and search across your data with AI-powered vector embeddings.</p>
                </div>
                
                <!-- Empty State (No Project Selected) -->
                <div v-if="!projectName || !projectVersion" class="d-flex flex-column align-center justify-center" style="min-height: 500px;">
                    <v-icon size="100" color="grey-lighten-1" class="mb-6">mdi-folder-open-outline</v-icon>
                    <h3 class="text-h5 text-grey mb-3">No Project Selected</h3>
                    <p class="text-body-1 text-grey mb-6">Select a project to view and manage data stores</p>
                </div>

                <!-- Empty State (No Data Stores) -->
                <div v-else-if="dataStores.length === 0 && !showCreateForm && !showImportForm" class="d-flex flex-column align-center justify-center" style="min-height: 500px;">
                    <v-icon size="100" color="grey-lighten-1" class="mb-6">mdi-database-outline</v-icon>
                    <h3 class="text-h5 text-grey mb-3">No Data Stores Available</h3>
                    <p class="text-body-1 text-grey mb-6">Create your first data store or import an existing one from another project</p>
                    <v-menu>
                        <template v-slot:activator="{ props }">
                            <v-btn
                                color="primary"
                                size="large"
                                variant="flat"
                                v-bind="props"
                                prepend-icon="mdi-plus"
                                append-icon="mdi-menu-down"
                            >
                                Create Data Store
                            </v-btn>
                        </template>
                        <v-list density="compact">
                            <v-list-item @click="openCreateForm" class="menu-item-small">
                                <template v-slot:prepend>
                                    <v-icon size="large">mdi-database-plus</v-icon>
                                </template>
                                <v-list-item-title>New Data Store</v-list-item-title>
                            </v-list-item>
                            <v-list-item @click="openImportForm" class="menu-item-small">
                                <template v-slot:prepend>
                                    <v-icon size="large">mdi-database-import</v-icon>
                                </template>
                                <v-list-item-title>Import Data Store</v-list-item-title>
                            </v-list-item>
                        </v-list>
                    </v-menu>
                </div>

                <!-- List View with Search Bar -->
                <div v-else-if="!showCreateForm && !showImportForm && !selectedStore">
                    <!-- Search Bar and Actions -->
                    <div class="px-2 pt-0 pb-4">
                        <v-row>
                            <v-col cols="6">
                                <v-text-field 
                                    v-model="searchText" 
                                    label="Search" 
                                    prepend-inner-icon="mdi-magnify" 
                                    variant="outlined" 
                                    hide-details 
                                    single-line 
                                    clearable 
                                    density="compact"
                                ></v-text-field>
                            </v-col>
                            <v-col cols="6" class="d-flex justify-end align-center">
                                <v-menu>
                                    <template v-slot:activator="{ props }">
                                        <v-btn
                                            variant="plain"
                                            density="comfortable"
                                            size="small"
                                            v-bind="props"
                                            prepend-icon="mdi-plus"
                                            append-icon="mdi-menu-down"
                                        >
                                            Create Data Store
                                        </v-btn>
                                    </template>
                                    <v-list density="compact">
                                        <v-list-item @click="openCreateForm" class="menu-item-small">
                                            <template v-slot:prepend>
                                                <v-icon size="small">mdi-database-plus</v-icon>
                                            </template>
                                            <v-list-item-title>New Data Store</v-list-item-title>
                                        </v-list-item>
                                        <v-list-item @click="openImportForm" class="menu-item-small">
                                            <template v-slot:prepend>
                                                <v-icon size="small">mdi-database-import</v-icon>
                                            </template>
                                            <v-list-item-title>Import Data Store</v-list-item-title>
                                        </v-list-item>
                                    </v-list>
                                </v-menu>
                            </v-col>
                        </v-row>
                    </div>

                    <!-- Data Stores Table -->
                    <v-card class="pa-0 mb-4 border-sm" variant="plain">
                        <div class="px-4 pt-2">
                            <v-data-table
                                :headers="dataStoreHeaders"
                                :items="filteredDataStoresSearch"
                                :items-per-page="10"
                                class="datastores-table"
                            >
                                <template v-slot:item.storeName="{ item }">
                                    <v-icon size="small" class="mr-2">mdi-database</v-icon>
                                    <span>{{ item.storeName }}</span>
                                </template>
                                
                                <template v-slot:item.fileCount="{ item }">
                                    {{ item.fileCount || 0 }}
                                </template>
                                
                                <template v-slot:item.created_at="{ item }">
                                    {{ formatDate(item.createdAt) }}
                                </template>
                                
                                <template v-slot:item.lastUpdated="{ item }">
                                    {{ formatDate(item.lastUpdated) }}
                                </template>
                                
                                <template v-slot:item.actions="{ item }">
                                    <div class="d-flex justify-center">
                                        <v-tooltip location="bottom">
                                            <template v-slot:activator="{ props }">
                                                <v-btn
                                                    icon
                                                    size="small"
                                                    variant="text"
                                                    v-bind="props"
                                                    @click.stop="selectStore(item)"
                                                >
                                                    <v-icon size="small">mdi-eye</v-icon>
                                                </v-btn>
                                            </template>
                                            <span>View Store</span>
                                        </v-tooltip>
                                        
                                        <v-tooltip location="bottom">
                                            <template v-slot:activator="{ props }">
                                                <v-btn
                                                    icon
                                                    size="small"
                                                    variant="text"
                                                    v-bind="props"
                                                    @click.stop="editDataStore(item)"
                                                >
                                                    <v-icon size="small">mdi-pencil</v-icon>
                                                </v-btn>
                                            </template>
                                            <span>Edit Store</span>
                                        </v-tooltip>
                                        
                                        <v-tooltip location="bottom">
                                            <template v-slot:activator="{ props }">
                                                <v-btn
                                                    icon
                                                    size="small"
                                                    variant="text"
                                                    v-bind="props"
                                                    @click="confirmDeleteStore(item)"
                                                >
                                                    <v-icon size="small">mdi-delete</v-icon>
                                                </v-btn>
                                            </template>
                                            <span>Remove Store</span>
                                        </v-tooltip>
                                    </div>
                                </template>
                            </v-data-table>
                        </div>
                    </v-card>
                </div>

                <!-- Create Form View -->
                <div v-else-if="showCreateForm" class="form-container">
                    <div class="form-wrapper">
                        <div class="d-flex align-center mb-2">
                            <v-btn 
                                icon
                                variant="text"
                                @click="cancelForms"
                                class="mr-2"
                            >
                                <v-icon>mdi-arrow-left</v-icon>
                            </v-btn>
                            <h2 class="text-h5">Create New Data Store</h2>
                        </div>
                        <p class="text-body-1 text-grey mb-4">Data stores use vector embeddings to enable semantic search across your files</p>
                                
                                <v-form ref="createStoreForm">
                                    <!-- Store Name -->
                                    <div style="max-width: 500px;">
                                        <v-label class="mb-2 font-weight-medium">
                                            Store Name <span class="text-red">*</span>
                                            <v-tooltip location="top" max-width="350">
                                                <template v-slot:activator="{ props }">
                                                    <v-icon size="small" v-bind="props" class="ml-1">mdi-information-outline</v-icon>
                                                </template>
                                                <span>A unique identifier for this data store. Use lowercase letters, numbers, hyphens, and underscores. <strong>Note:</strong> Store names cannot be changed after creation.</span>
                                            </v-tooltip>
                                        </v-label>
                                        <v-text-field
                                            v-model="newStoreName"
                                            variant="outlined"
                                            density="compact"
                                            clearable
                                            placeholder="e.g., product_docs, customer_data"
                                            :rules="[rules.required, rules.storeName]"
                                            class="mb-4"
                                        ></v-text-field>
                                    </div>

                                    <!-- Description -->
                                    <div style="max-width: 700px;">
                                        <v-label class="mb-2 font-weight-medium">
                                            Description <span class="text-red">*</span>
                                            <v-tooltip location="top">
                                                <template v-slot:activator="{ props }">
                                                    <v-icon size="small" v-bind="props" class="ml-1">mdi-information-outline</v-icon>
                                                </template>
                                                <span>Describe the purpose and contents of this data store for future reference.</span>
                                            </v-tooltip>
                                        </v-label>
                                        <v-textarea
                                            v-model="newStoreDescription"
                                            variant="outlined"
                                            density="compact"
                                            rows="2"
                                            no-resize
                                            clearable
                                            counter
                                            maxlength="1000"
                                            placeholder="Describe the purpose of this data store..."
                                            :rules="[rules.required, rules.maxLength]"
                                            class="mb-4"
                                        ></v-textarea>
                                    </div>

                                    <!-- Custom Attributes -->
                                    <div style="max-width: 700px;">
                                        <v-label class="mb-2 font-weight-medium">Custom Attributes</v-label>
                                        <p class="text-body-2 text-grey mb-3">Define custom metadata fields for files in this data store</p>
                                        <v-btn
                                            variant="text"
                                            prepend-icon="mdi-tag-multiple"
                                            @click="openManageAttributesDialogFromCreate"
                                            block
                                            class="mb-4"
                                        >
                                            Manage Custom Attributes
                                            <v-chip v-if="localCustomAttributes.length > 0" size="small" class="ml-2">
                                                {{ localCustomAttributes.length }}
                                            </v-chip>
                                        </v-btn>

                                        <!-- Display Custom Attributes List -->
                                        <v-card v-if="localCustomAttributes.length === 0" variant="text" class="pa-3 text-medium-emphasis mb-4">
                                            No custom attributes configured yet. Click "Manage Custom Attributes" to create attributes.
                                        </v-card>

                                        <v-list v-if="localCustomAttributes.length > 0" class="border-sm pa-0 mb-4">
                                            <v-list-item
                                                v-for="(attr, index) in localCustomAttributes"
                                                :key="index"
                                                class="attribute-item"
                                            >
                                                <template v-slot:prepend>
                                                    <v-icon class="mr-3">mdi-tag</v-icon>
                                                </template>
                                                <v-list-item-title>
                                                    <strong>{{ attr.name }}</strong> ({{ attr.dataType }})
                                                </v-list-item-title>
                                                <v-list-item-subtitle>
                                                    {{ attr.description }}
                                                    <span v-if="attr.allowableValues && attr.allowableValues.length > 0" class="ml-2">
                                                        • Values: {{ attr.allowableValues.join(', ') }}
                                                    </span>
                                                </v-list-item-subtitle>
                                            </v-list-item>
                                        </v-list>
                                    </div>

                                    <!-- Error Message -->
                                    <v-alert v-if="createStoreError" type="error" density="compact" class="mb-4">
                                        {{ createStoreError }}
                                    </v-alert>
                                </v-form>

                                <!-- Action Buttons -->
                                <div class="d-flex justify-end gap-2 mt-4">
                                    <v-btn
                                        variant="text"
                                        @click="cancelForms"
                                        :disabled="isCreatingStore"
                                        class="mr-2"
                                    >
                                        Cancel
                                    </v-btn>
                                    <v-btn
                                        variant="text"
                                        @click="createStore"
                                        :loading="isCreatingStore"
                                        :disabled="!isCreateFormValid"
                                    >
                                        Create
                                    </v-btn>
                                </div>
                    </div>
                </div>

                <!-- Import Form View -->
                <div v-else-if="showImportForm" class="form-container">
                    <div class="form-wrapper">
                        <div class="d-flex align-center mb-2">
                            <v-btn 
                                icon
                                variant="text"
                                @click="cancelForms"
                                class="mr-2"
                            >
                                <v-icon>mdi-arrow-left</v-icon>
                            </v-btn>
                            <h2 class="text-h5">Import Data Store</h2>
                        </div>
                        <p class="text-body-1 text-grey mb-4">Import external data stores to grant them access to the current project.</p>

                        <v-form ref="importStoreForm">
                            <v-card-text class="px-0 py-2">
                                <!-- Step Indicator -->
                                <v-stepper v-model="importStep" alt-labels class="elevation-0 mb-4">
                                    <v-stepper-header>
                                        <v-stepper-item :value="1" title="Select Stores" :complete="importStep > 1"></v-stepper-item>
                                        <v-divider></v-divider>
                                        <v-stepper-item :value="2" title="Confirm & Import"></v-stepper-item>
                                    </v-stepper-header>
                                </v-stepper>

                                <!-- Step 1: Select Data Stores -->
                                <v-list-item class="pa-2 mb-2" v-if="importStep === 1">
                                    <v-alert type="info" variant="tonal" density="compact" class="mb-4">
                                        Select one or more external data stores to import into the current project.
                                    </v-alert>

                                    <div v-if="loadingAllStores" class="text-center py-8">
                                        <v-progress-circular indeterminate color="primary"></v-progress-circular>
                                        <p class="mt-4 text-medium-emphasis">Loading data stores...</p>
                                    </div>

                                    <div v-else-if="filteredAvailableStores.length === 0" class="text-center py-8">
                                        <v-icon size="64" class="text-medium-emphasis">mdi-database-off</v-icon>
                                        <p class="text-h6 mt-4 text-medium-emphasis">No other data stores exist</p>
                                        <p class="text-medium-emphasis">All available data stores are already imported to this project</p>
                                    </div>

                                    <div v-else style="max-height: 400px; overflow-y: auto;">
                                        <v-list>
                                            <v-list-item
                                                v-for="store in filteredAvailableStores"
                                                :key="`${store.projectName}-${store.projectVersion}-${store.storeName}`"
                                                @click="toggleStoreSelection(store)"
                                                class="mb-2"
                                            >
                                                <template v-slot:prepend>
                                                    <v-checkbox-btn
                                                        :model-value="isStoreSelected(store)"
                                                        @click.stop="toggleStoreSelection(store)"
                                                    ></v-checkbox-btn>
                                                </template>
                                                <v-list-item-title>
                                                    <v-icon class="mr-2" size="small">mdi-database</v-icon>
                                                    {{ store.storeName }}
                                                </v-list-item-title>
                                                <v-list-item-subtitle>
                                                    {{ store.description }}
                                                </v-list-item-subtitle>
                                                <template v-slot:append>
                                                    <div class="text-caption">
                                                        <v-chip size="small" color="info">
                                                            <v-icon start size="x-small">mdi-file-multiple</v-icon>
                                                            {{ store.fileCount || 0 }} files
                                                        </v-chip>
                                                    </div>
                                                </template>
                                            </v-list-item>
                                        </v-list>
                                    </div>

                                    <div class="mt-4">
                                        Selected: <strong>{{ selectedStoresForImport.length }}</strong> data store{{ selectedStoresForImport.length !== 1 ? 's' : '' }}
                                    </div>
                                </v-list-item>

                                <!-- Step 2: Review and Confirm -->
                                <v-list-item class="pa-2 mb-2" v-if="importStep === 2">
                                    <!-- Graph View (reusing from dialog) -->
                                    <div v-if="!importing && !importResults">
                                        <div class="import-graph-container">
                                            <div class="graph-column">
                                                <h3 class="text-subtitle-1 mb-3 text-center">
                                                    <v-icon class="mr-1">mdi-database</v-icon>
                                                    Data Store{{ selectedStoresForImport.length !== 1 ? 's' : '' }}
                                                </h3>
                                                <div class="graph-items">
                                                    <v-card
                                                        v-for="store in selectedStoresForImport"
                                                        :key="`${store.projectName}-${store.projectVersion}-${store.storeName}`"
                                                        class="graph-node store-node mb-2"
                                                        elevation="2"
                                                    >
                                                        <v-card-text class="pa-3">
                                                            <div class="d-flex align-center">
                                                                <v-icon color="primary" class="mr-2">mdi-database</v-icon>
                                                                <div class="flex-grow-1">
                                                                    <div class="font-weight-medium">{{ store.storeName }}</div>
                                                                    <div class="text-caption text-medium-emphasis">
                                                                        {{ store.projectName }}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </v-card-text>
                                                    </v-card>
                                                </div>
                                            </div>
                                            <div class="graph-arrow">
                                                <v-icon size="64">mdi-arrow-right</v-icon>
                                                <div class="text-caption text-medium-emphasis mt-2">Grant Access To</div>
                                            </div>
                                            <div class="graph-column">
                                                <h3 class="text-subtitle-1 mb-3 text-center">
                                                    <v-icon class="mr-1">mdi-folder</v-icon>
                                                    Current Project
                                                </h3>
                                                <div class="graph-items">
                                                    <v-card
                                                        class="graph-node project-node mb-2"
                                                        elevation="2"
                                                    >
                                                        <v-card-text class="pa-3">
                                                            <div class="d-flex align-center">
                                                                <v-icon class="mr-2">mdi-folder</v-icon>
                                                                <div class="flex-grow-1">
                                                                    <div class="font-weight-medium">{{ projectName }}</div>
                                                                    <div class="text-caption text-medium-emphasis">
                                                                        v{{ projectVersion }}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </v-card-text>
                                                    </v-card>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <!-- Import in progress -->
                                    <div v-if="importing" class="text-center py-8">
                                        <v-progress-circular indeterminate color="primary" size="64"></v-progress-circular>
                                        <p class="text-h6 mt-4">Importing data stores...</p>
                                        <p class="text-caption text-medium-emphasis">This may take a few moments</p>
                                    </div>

                                    <!-- Import results -->
                                    <div v-if="importResults">
                                        <div v-if="importResults.success.length > 0" class="mb-4">
                                            <h4 class="text-subtitle-1 mb-2">
                                                <v-icon color="success" class="mr-1">mdi-check-circle</v-icon>
                                                Successfully Imported ({{ importResults.success.length }})
                                            </h4>
                                            <v-list density="compact" class="mb-2">
                                                <v-list-item 
                                                    v-for="(item, idx) in importResults.success" 
                                                    :key="idx"
                                                    density="compact"
                                                >
                                                    <v-list-item-title class="text-body-2">
                                                        <v-icon size="small" class="mr-2">mdi-database</v-icon>
                                                        {{ item.storeName }} → {{ item.targetProject }} ({{ item.targetVersion }})
                                                    </v-list-item-title>
                                                </v-list-item>
                                            </v-list>
                                        </div>

                                        <div v-if="importResults.failed.length > 0">
                                            <h4 class="text-subtitle-1 mb-2">
                                                <v-icon color="error" class="mr-1">mdi-alert-circle</v-icon>
                                                Failed Imports ({{ importResults.failed.length }})
                                            </h4>
                                            <v-list density="compact">
                                                <v-list-item 
                                                    v-for="(item, idx) in importResults.failed" 
                                                    :key="idx"
                                                    density="compact"
                                                >
                                                    <v-list-item-title class="text-body-2">
                                                        <v-icon size="small" color="error" class="mr-2">mdi-database</v-icon>
                                                        {{ item.storeName }} → {{ item.targetProject }} (v{{ item.targetVersion }})
                                                    </v-list-item-title>
                                                    <v-list-item-subtitle class="text-caption text-error">
                                                        {{ item.error }}
                                                    </v-list-item-subtitle>
                                                </v-list-item>
                                            </v-list>
                                        </div>
                                    </div>
                                </v-list-item>
                            </v-card-text>
                        </v-form>

                        <!-- Action Buttons -->
                        <div class="d-flex justify-end mt-4">
                            <v-btn 
                                v-if="importStep > 1 && !importing && !importResults" 
                                variant="text"
                                prepend-icon="mdi-chevron-left"
                                @click="importStep--"
                                class="mr-2"
                            >
                                Back
                            </v-btn>
                            <v-spacer></v-spacer>
                            <v-btn 
                                v-if="importStep === 1" 
                                variant="text"
                                @click="cancelForms"
                                class="mr-2"
                            >
                                Cancel
                            </v-btn>
                            <v-btn 
                                v-if="importStep === 1" 
                                variant="text"
                                @click="importStep = 2"
                                :disabled="selectedStoresForImport.length === 0"
                            >
                                Next
                            </v-btn>
                            <v-btn 
                                v-if="importStep === 2 && !importing && !importResults" 
                                variant="text"
                                @click="cancelForms"
                                class="mr-2"
                            >
                                Cancel
                            </v-btn>
                            <v-btn 
                                v-if="importStep === 2 && !importResults" 
                                variant="text"
                                prepend-icon="mdi-database-import"
                                @click="executeImport"
                                :loading="importing"
                            >
                                Import
                            </v-btn>
                            <v-btn 
                                v-if="importResults" 
                                variant="text" 
                                @click="closeImportForm"
                            >
                                Done
                            </v-btn>
                        </div>
                    </div>
                </div>

                <!-- Select Store Message -->


                <!-- Files Table -->
                <div v-if="selectedStore && !showCreateForm && !showImportForm">
                    <!-- Header with Back Button -->
                    <div class="px-0 pt-0 pb-2">
                        <div class="d-flex justify-space-between align-center" style="width: 100%">
                            <div class="d-flex align-center">
                                <v-btn icon variant="text" @click="selectedStore = null" class="mr-2">
                                    <v-icon>mdi-arrow-left</v-icon>
                                </v-btn>
                                <span class="text-h5">{{ selectedStore.storeName }}</span>
                            </div>
                        </div>
                    </div>

                    <div v-if="selectedStore.description" class="px-0 mb-4 text-body-2 text-grey">
                        {{ selectedStore.description }}
                    </div>

                    <!-- Toolbar with buttons -->
                    <v-card v-if="!isUploading" class="mb-4" variant="text">
                        <v-row align="center">
                            <v-col cols="auto" class="py-4">
                                <v-tooltip text="Refresh Files">
                                    <template v-slot:activator="{ props }">
                                        <v-btn
                                            v-bind="props"
                                            @click="loadStoreFiles(selectedStore.storeName)"
                                            :loading="loadingFiles"
                                            class="mr-4"
                                            variant="tonal"
                                        >
                                            <v-icon>mdi-refresh</v-icon>
                                        </v-btn>
                                    </template>
                                </v-tooltip>

                                <v-tooltip text="Upload Files">
                                    <template v-slot:activator="{ props }">
                                        <v-btn
                                            v-bind="props"
                                            @click="focusUploadSection"
                                            class="mr-4"
                                            variant="tonal"
                                        >
                                            <v-icon>mdi-upload</v-icon>
                                        </v-btn>
                                    </template>
                                </v-tooltip>

                                <v-tooltip text="Manage Custom Attributes">
                                    <template v-slot:activator="{ props }">
                                        <v-btn
                                            v-bind="props"
                                            @click="openManageAttributesDialog"
                                            class="mr-4"
                                            variant="tonal"
                                        >
                                            <v-icon>mdi-tag-multiple</v-icon>
                                        </v-btn>
                                    </template>
                                </v-tooltip>
                            </v-col>
                        </v-row>
                    </v-card>
                    
                    <!-- Reprocessing Progress -->
                    <v-card v-if="isReprocessing" class="mb-4 pa-4" elevation="2">
                        <div class="d-flex align-center mb-3">
                            <v-icon
                                :color="getStatusColor(reprocessingStatus)"
                                :class="{ 'rotating-icon': reprocessingStatus === 'reprocessing' || reprocessingStatus === 'starting' }"
                                class="mr-3"
                                size="large"
                            >
                                {{ getReprocessingIcon(reprocessingStatus) }}
                            </v-icon>
                            <div class="flex-grow-1">
                                <div class="text-subtitle-1 font-weight-medium">{{ reprocessingMessage }}</div>
                                <div v-if="reprocessingCurrentFile" class="text-caption text-medium-emphasis mt-1">
                                    <v-icon size="x-small" class="mr-1">mdi-file-document-outline</v-icon>
                                    {{ reprocessingCurrentFile }}
                                </div>
                            </div>
                            <v-chip
                                :color="getStatusColor(reprocessingStatus)"
                                size="small"
                                variant="flat"
                            >
                                {{ Math.round(reprocessingProgress) }}%
                            </v-chip>
                        </div>
                        
                        <v-progress-linear
                            :model-value="reprocessingProgress"
                            :color="getStatusColor(reprocessingStatus)"
                            height="8"
                            rounded
                        ></v-progress-linear>
                        
                        <!-- Individual File Status Grid - Only shown for attribute reprocessing -->
                        <div v-if="reprocessingType === 'attributes' && Object.keys(reprocessingFileStatuses).length > 0" class="file-status-grid mt-4">
                            <div
                                v-for="(status, fileName) in reprocessingFileStatuses"
                                :key="fileName"
                                class="file-status-card"
                            >
                                <div class="d-flex align-center mb-2">
                                    <v-icon
                                        :color="getFileStatusColor(status.status)"
                                        :class="{ 'rotating-icon': status.status === 'processing' }"
                                        size="small"
                                        class="mr-2"
                                    >
                                        {{ getFileStatusIcon(status.status) }}
                                    </v-icon>
                                    <div class="flex-grow-1">
                                        <div class="text-caption font-weight-medium text-truncate" :title="fileName">
                                            {{ fileName }}
                                        </div>
                                    </div>
                                </div>
                                <v-progress-linear
                                    :model-value="status.progress"
                                    :color="getFileStatusColor(status.status)"
                                    height="4"
                                    rounded
                                    class="mb-1"
                                ></v-progress-linear>
                                <div class="text-caption" :class="getFileStatusTextClass(status.status)">
                                    {{ status.message }}
                                </div>
                            </div>
                        </div>
                    </v-card>
                    
                    <!-- Loading State -->
                    <div v-if="loadingFiles">
                        <v-skeleton-loader
                            type="table-heading, table-row-divider@3, table-tfoot"
                            class="mb-4"
                        ></v-skeleton-loader>
                    </div>
                    
                    <!-- Files Info - shown when files are loaded -->
                    <div v-else-if="storeFiles.length > 0 && !isUploading && !loadingFiles" class="mb-6 d-flex align-center justify-space-between">
                        <v-text-field
                            v-model="fileSearchFilter"
                            label="Filter Files"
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
                                <v-icon size="small" start>mdi-file-multiple</v-icon>
                                {{ storeFiles.length }} file{{ storeFiles.length !== 1 ? 's' : '' }}
                            </v-chip>
                            <v-chip color="info" size="small">
                                <v-icon size="small" start>mdi-tag-multiple</v-icon>
                                {{ selectedStore.customAttributesSchema?.length || 0 }} custom attribute{{ (selectedStore.customAttributesSchema?.length || 0) !== 1 ? 's' : '' }}
                            </v-chip>
                        </div>
                    </div>
                    
                    <!-- Files Table -->
                    <v-card v-if="storeFiles.length > 0 && !showUploadSection && !loadingFiles" class="pa-0 mb-4 border-sm" variant="plain">
                        <div class="px-4 pt-2">
                            <v-data-table
                                :headers="fileHeaders"
                                :items="filteredFiles"
                                :items-per-page="15"
                                item-value="file_name"
                                class="files-table"
                            >
                                <template v-slot:item.file_name="{ item }">
                                    <v-icon size="small" class="mr-2">mdi-file-document-outline</v-icon>
                                    {{ getFileNameWithoutExtension(item.file_name) }}
                                </template>
                                
                                <template v-slot:item.file_type="{ item }">
                                    <v-chip size="small" variant="tonal">
                                        {{ item.file_type || 'unknown' }}
                                    </v-chip>
                                </template>
                                
                                <template v-slot:item.description_text="{ item }">
                                    <div class="d-flex align-center" style="cursor: pointer; max-width: 100%;" @click="viewDescription(item)">
                                        <div class="text-truncate" style="flex: 1; min-width: 0;" :title="item.description_text">
                                            {{ item.description_text || 'No description' }}
                                        </div>
                                        <v-icon size="small" class="ml-2 flex-shrink-0" color="primary">mdi-arrow-expand</v-icon>
                                    </div>
                                </template>
                                
                                <template v-slot:item.custom_attributes="{ item }">
                                    <div v-if="item.custom_attributes && Object.keys(item.custom_attributes).length > 0">
                                        <div v-for="(value, key) in item.custom_attributes" :key="key" class="mb-1">
                                            <strong>{{ key }}:</strong> {{ value }}
                                        </div>
                                    </div>
                                    <span v-else class="text-medium-emphasis">None</span>
                                </template>
                                
                                <template v-slot:item.createdAt="{ item }">
                                    {{ formatDate(item.createdAt) }}
                                </template>
                                
                                <template v-slot:item.actions="{ item }">
                                    <div class="d-flex justify-center">
                                        <v-tooltip location="bottom">
                                            <template v-slot:activator="{ props }">
                                                <v-btn
                                                    icon
                                                    size="small"
                                                    variant="text"
                                                    v-bind="props"
                                                    @click="confirmDeleteFile(item)"
                                                    :disabled="isReprocessing"
                                                >
                                                    <v-icon size="small">mdi-delete</v-icon>
                                                </v-btn>
                                            </template>
                                            <span>Delete File</span>
                                        </v-tooltip>
                                    </div>
                                </template>
                            </v-data-table>
                        </div>
                    </v-card>
                    
                    <!-- Inline Upload Interface (shown for empty state or after files) -->
                    <div v-if="!loadingFiles && (storeFiles.length === 0 || showUploadSection)" class="pa-8 text-center" ref="uploadSection">
                        <!-- Empty State Message -->
                        <p v-if="!isUploading & storeFiles.length === 0" class="text-h6">No files uploaded yet</p>
                        <p v-if="!isUploading & storeFiles.length === 0" class="text-medium-emphasis mb-6">Upload your first file to enable AI-powered semantic search</p>
                        <p v-if="!isUploading &  storeFiles.length > 0" class="text-h6 mb-6">Upload Additional Files</p>
                        
                        <!-- File Drop Zone Container -->
                        <div v-if="!isUploading" style="max-width: 700px; margin: 0 auto;">
                            <!-- File Drop Zone -->
                            <div
                                class="file-drop-zone"
                                :class="{ 'file-drop-active': isDragging, 'file-selected': uploadFiles.length > 0 }"
                                @drop.prevent="handleFileDrop"
                                @dragover.prevent="isDragging = true"
                                @dragleave.prevent="isDragging = false"
                                @click="triggerFileInput"
                            >
                            <input
                                ref="fileInput"
                                type="file"
                                multiple
                                style="display: none"
                                accept=".txt,.csv,.docx,.json,.xlsx,.pdf"
                                @change="selectFile"
                                :disabled="isUploading"
                            />
                            <div v-if="uploadFiles.length === 0" class="text-center">
                                <v-icon size="48">mdi-cloud-upload-outline</v-icon>
                                <p class="text-h6 mt-3">Drag & Drop Files Here</p>
                                <p class="text-medium-emphasis">or click to browse</p>
                                <v-chip class="mt-2" size="small" variant="tonal">
                                    Max size: {{ maxFileSizeMB }}MB per file
                                </v-chip>
                                <v-chip class="mt-2 ml-2" size="small" variant="tonal">
                                    Supported: .txt, .csv, .docx, .json, .xlsx, .pdf
                                </v-chip>
                            </div>
                            <div v-else class="text-center">
                                <v-icon size="48" color="success">mdi-file-check</v-icon>
                                <p class="text-h6 mt-3">{{ uploadFiles.length }} file{{ uploadFiles.length !== 1 ? 's' : '' }} selected</p>
                                <div class="mt-3" style="max-height: 200px; overflow-y: auto;">
                                    <v-chip
                                        v-for="(file, index) in uploadFiles"
                                        :key="index"
                                        class="ma-1"
                                        size="small"
                                        closable
                                        @click:close="removeFile(index)"
                                        :disabled="isUploading"
                                        prepend-icon="mdi-file-document-outline"
                                    >
                                        {{ file.name }} ({{ formatFileSize(file.size) }})
                                    </v-chip>
                                </div>
                                <v-btn
                                    v-if="!isUploading"
                                    size="small"
                                    variant="text"
                                    color="error"
                                    class="mt-2"
                                    prepend-icon="mdi-close"
                                    @click.stop="clearFiles"
                                >
                                    Remove All
                                </v-btn>
                            </div>
                        </div>
                        </div>

                        <!-- Upload Progress - Individual File Cards -->
                        <div v-if="isUploading" class="mt-6" style="max-width: 700px; margin: 24px auto 0;">
                            <v-card
                                v-for="(fileProgress, index) in uploadFilesProgress"
                                :key="index"
                                class="mb-3"
                                elevation="2"
                            >
                                <v-card-text class="pa-4">
                                    <div class="d-flex align-center mb-2">
                                        <v-icon
                                            :color="getStatusColor(fileProgress.status)"
                                            :class="{ 'rotating-icon': fileProgress.status !== 'complete' && fileProgress.status !== 'error' && fileProgress.status !== 'waiting' }"
                                            class="mr-2"
                                        >
                                            {{ getStatusIcon(fileProgress.status) }}
                                        </v-icon>
                                        <span class="font-weight-medium flex-grow-1">{{ fileProgress.fileName }}</span>
                                        <v-chip
                                            :color="getStatusColor(fileProgress.status)"
                                            size="small"
                                            variant="flat"
                                        >
                                            {{ Math.round(fileProgress.progress) }}%
                                        </v-chip>
                                    </div>
                                    
                                    <v-progress-linear
                                        :model-value="fileProgress.progress"
                                        :color="getStatusColor(fileProgress.status)"
                                        height="8"
                                        rounded
                                        class="mb-2"
                                    ></v-progress-linear>
                                    
                                    <div class="text-caption" :class="fileProgress.error ? 'text-error' : 'text-medium-emphasis'">
                                        {{ fileProgress.message }}
                                    </div>
                                </v-card-text>
                            </v-card>
                        </div>

                        <!-- Error Message -->
                        <v-alert v-if="uploadError" type="error" density="compact" class="mt-4" style="max-width: 700px; margin: 16px auto 0;">
                            {{ uploadError }}
                        </v-alert>

                        <!-- Info about AI features -->
                        <v-alert v-if="!isUploading && uploadFiles.length > 0" type="info" density="compact" class="mt-4" variant="tonal" style="max-width: 700px; margin: 16px auto 0;">
                            <span v-if="!selectedStore?.customAttributesSchema?.length || selectedStore.customAttributesSchema.length === 0">
                                This file will be automatically analyzed by AI to generate a description.
                            </span>
                            <span v-else-if="selectedStore.customAttributesSchema.length === 1">
                                This file will be automatically analyzed by AI to generate a description and assign values to {{ selectedStore.customAttributesSchema.length }} custom attribute.
                            </span>
                            <span v-else>
                                This file will be automatically analyzed by AI to generate a description and assign values to {{ selectedStore.customAttributesSchema.length }} custom attributes.
                            </span>
                        </v-alert>

                        <!-- Upload and Cancel Buttons -->
                        <div v-if="!isUploading" class="d-flex justify-end gap-2 mt-4" style="max-width: 700px; margin: 16px auto 0;">
                            <v-btn
                                variant="text"
                                @click="hideUploadSection"
                            >
                                Cancel
                            </v-btn>
                            <v-btn
                                variant="text"
                                prepend-icon="mdi-upload"
                                @click="uploadFileToStore"
                                :disabled="uploadFiles.length === 0"
                            >
                                Upload {{ uploadFiles.length }} file{{ uploadFiles.length !== 1 ? 's' : '' }}
                            </v-btn>
                        </div>
                    </div>
                </div>
            </v-col>
        </v-row>



        <!-- Manage Custom Attributes Dialog -->
        <v-dialog v-model="manageAttributesDialog" max-width="900px" persistent>
            <v-card class="pa-4">
                <v-card-title>
                    <span class="text-h5">Manage Custom Attributes</span>
                </v-card-title>
                <v-card-subtitle class="mb-6 text-wrap">
                    <span>Define custom attributes that will be automatically populated for uploaded files using AI</span>
                </v-card-subtitle>

                <v-card-text class="px-4 py-0">
                    <!-- Existing Attributes List -->
                    <div>
                        <v-card v-if="localCustomAttributes.length === 0 && editingAttributeIndex === null" variant="outlined" class="pa-3 text-medium-emphasis mb-2">
                            No custom attributes configured yet. Click "Add Attribute" below to create your first attribute.
                        </v-card>

                        <v-list v-if="localCustomAttributes.length > 0" class="border-sm-no-bottom pa-0 mb-2">
                            <v-list-item
                                v-for="(attr, index) in localCustomAttributes"
                                :key="index"
                                class="attribute-item"
                            >
                                <template v-slot:prepend>
                                    <v-icon class="mr-3" :color="attr._removed ? 'error' : ''">{{ attr._removed ? 'mdi-tag-off' : 'mdi-tag' }}</v-icon>
                                </template>
                                <v-list-item-title class="d-flex align-center">
                                    <span :class="{ 'text-decoration-line-through text-medium-emphasis': attr._removed }">
                                        <strong>{{ attr.name }}</strong>&nbsp;({{ attr.dataType }})
                                    </span>
                                    <v-chip
                                        v-if="attr._removed"
                                        size="x-small"
                                        color="error"
                                        variant="flat"
                                        class="ml-2"
                                    >
                                        REMOVED
                                    </v-chip>
                                    <v-chip
                                        v-else-if="getAttributeStatus(attr) === 'new'"
                                        size="x-small"
                                        color="success"
                                        variant="flat"
                                        class="ml-2"
                                    >
                                        NEW
                                    </v-chip>
                                    <v-chip
                                        v-else-if="getAttributeStatus(attr) === 'updated'"
                                        size="x-small"
                                        color="#1867C0"
                                        variant="flat"
                                        class="ml-2"
                                    >
                                        UPDATED
                                    </v-chip>
                                </v-list-item-title>
                                <v-list-item-subtitle :class="{ 'text-decoration-line-through': attr._removed }">
                                    {{ attr.description }}
                                    <span v-if="attr.allowableValues && attr.allowableValues.length > 0" class="ml-2">
                                        • Values: {{ attr.allowableValues.join(', ') }}
                                    </span>
                                </v-list-item-subtitle>
                                <template v-slot:append>
                                    <v-tooltip v-if="attr._removed" text="Restore attribute" location="top">
                                        <template v-slot:activator="{ props }">
                                            <v-btn icon size="small" variant="text" @click="restoreRemovedAttribute(index)" v-bind="props">
                                                <v-icon>mdi-restore</v-icon>
                                            </v-btn>
                                        </template>
                                    </v-tooltip>
                                    <template v-else>
                                        <v-tooltip v-if="getAttributeStatus(attr) === 'updated'" text="Revert changes" location="top">
                                            <template v-slot:activator="{ props }">
                                                <v-btn icon size="small" variant="text" @click="revertAttribute(index)" v-bind="props" class="mr-2">
                                                    <v-icon>mdi-undo</v-icon>
                                                </v-btn>
                                            </template>
                                        </v-tooltip>
                                        <v-tooltip text="Edit attribute" location="top">
                                            <template v-slot:activator="{ props }">
                                                <v-btn icon size="small" variant="text" @click="editAttribute(index)" v-bind="props" class="mr-2">
                                                    <v-icon>mdi-pencil</v-icon>
                                                </v-btn>
                                            </template>
                                        </v-tooltip>
                                        <v-tooltip text="Remove attribute" location="top">
                                            <template v-slot:activator="{ props }">
                                                <v-btn icon size="small" variant="text" @click="removeAttributeFromList(index)" v-bind="props">
                                                    <v-icon>mdi-delete</v-icon>
                                                </v-btn>
                                            </template>
                                        </v-tooltip>
                                    </template>
                                </template>
                            </v-list-item>
                        </v-list>

                        <!-- Add/Edit Attribute Button -->
                        <v-btn
                            v-if="editingAttributeIndex === null"
                            variant="text"
                            prepend-icon="mdi-plus"
                            @click="addNewAttribute"
                            class="mb-4"
                            block
                        >
                            Add Attribute
                        </v-btn>

                        <!-- Divider above form (shown when editing) -->
                        <v-divider v-if="editingAttributeIndex !== null" class="mt-6 mb-4"></v-divider>

                        <!-- Attribute Edit Form -->
                        <div v-if="editingAttributeIndex !== null" class="mb-4">
                            <p class="text-body-1 font-weight-medium mb-4">{{ editingAttributeIndex === -1 ? 'Add New Attribute' : 'Edit Attribute' }}</p>
                            
                            <v-row>
                                <v-col cols="12" md="6">
                                    <v-text-field
                                        v-model="currentAttribute.name"
                                        label="Attribute Name"
                                        variant="outlined"
                                        density="comfortable"
                                        hide-details
                                        placeholder="e.g., category, priority"
                                    ></v-text-field>
                                </v-col>

                                <v-col cols="12" md="6">
                                    <v-select
                                        v-model="currentAttribute.dataType"
                                        :items="dataTypes"
                                        label="Data Type"
                                        variant="outlined"
                                        density="comfortable"
                                        hide-details
                                    ></v-select>
                                </v-col>

                                <v-col cols="12">
                                    <v-textarea
                                        v-model="currentAttribute.description"
                                        label="Description"
                                        variant="outlined"
                                        density="comfortable"
                                        hide-details
                                        rows="2"
                                        placeholder="Describe what this attribute represents and how it should be populated"
                                    ></v-textarea>
                                </v-col>

                                <v-col cols="12">
                                    <v-text-field
                                        v-model="currentAttribute.allowableValuesStr"
                                        label="Allowable Values (Optional)"
                                        variant="outlined"
                                        density="comfortable"
                                        hide-details
                                        placeholder="Separate with commas: value1, value2, value3"
                                    ></v-text-field>
                                </v-col>
                            </v-row>

                            <div class="d-flex justify-start mt-4">
                                <v-btn variant="text" @click="cancelAttributeEdit" class="mr-2">Cancel</v-btn>
                                <v-btn variant="text" @click="saveAttribute" :disabled="!isAttributeFormValid">{{ editingAttributeIndex === -1 ? 'Add' : 'Update' }} Attribute</v-btn>
                            </div>
                        </div>

                        <v-divider v-if="editingAttributeIndex !== null" class="mb-2"></v-divider>
                    </div>
                </v-card-text>

                <v-card-actions>
                    <v-spacer></v-spacer>
                    <v-btn variant="text" @click="closeManageAttributesDialog">Close</v-btn>
                    <v-btn variant="text" @click="saveAllAttributes" :disabled="editingAttributeIndex !== null">Save</v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <!-- Edit Data Store Dialog -->
        <v-dialog v-model="editDataStoreDialog" max-width="800px" persistent>
            <v-card class="pa-4">
                <v-card-title class="text-h5 mb-4">Edit Data Store</v-card-title>
                
                <v-card-text>
                    <v-form ref="editStoreForm">
                        <!-- Store Name (Read-only) -->
                        <div style="max-width: 500px;">
                            <v-label class="mb-2 font-weight-medium">
                                Store Name
                                <v-tooltip location="top" max-width="300">
                                    <template v-slot:activator="{ props }">
                                        <v-icon size="small" v-bind="props" class="ml-1" color="info">mdi-information</v-icon>
                                    </template>
                                    <span>Store names cannot be changed after creation to maintain data integrity across systems.</span>
                                </v-tooltip>
                            </v-label>
                            <v-text-field
                                v-model="editStoreName"
                                variant="outlined"
                                density="compact"
                                readonly
                                disabled
                                class="mb-4"
                            ></v-text-field>
                        </div>

                        <!-- Description -->
                        <div style="max-width: 700px;">
                            <v-label class="mb-2 font-weight-medium">
                                Description <span class="text-red">*</span>
                            </v-label>
                            <v-textarea
                                v-model="editStoreDescription"
                                variant="outlined"
                                density="compact"
                                rows="3"
                                no-resize
                                clearable
                                placeholder="Describe the purpose of this data store..."
                                :rules="[rules.required]"
                                class="mb-4"
                            ></v-textarea>
                        </div>
                    </v-form>
                </v-card-text>

                <v-card-actions>
                    <v-spacer></v-spacer>
                    <v-btn variant="text" @click="cancelDataStoreEdit" :disabled="isSavingEdit">Cancel</v-btn>
                    <v-btn 
                        variant="text" 
                        @click="saveDataStoreEdit" 
                        :loading="isSavingEdit"
                        :disabled="!editStoreDescription || !editStoreDescription.trim()"
                    >
                        Save
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <!-- Delete Store Confirmation Dialog -->
        <v-dialog v-model="deleteStoreDialog" max-width="550px">
            <v-card>
                <v-card-title class="text-h5">Remove/Delete Data Store?</v-card-title>
                <v-card-text>
                    <p class="mb-4">What would you like to do with <strong>{{ storeToDelete?.storeName }}</strong>?</p>
                    
                    <v-radio-group v-model="deleteOption">
                        <v-radio value="remove" class="mb-2">
                            <template v-slot:label>
                                <div>
                                    <strong>Remove access from this project</strong>
                                    <div class="text-caption text-medium-emphasis">
                                        The data store will still be available in other projects. Metadata and files are preserved.
                                    </div>
                                </div>
                            </template>
                        </v-radio>
                        <v-radio value="delete" class="mt-2">
                            <template v-slot:label>
                                <div>
                                    <strong class="text-error">Delete permanently</strong>
                                    <div class="text-caption text-medium-emphasis">
                                        Permanently delete the table, all embeddings, and file metadata ({{ storeToDelete?.fileCount || 0 }} files) from all projects. This action cannot be undone.
                                    </div>
                                </div>
                            </template>
                        </v-radio>
                    </v-radio-group>
                </v-card-text>
                <v-card-actions>
                    <v-spacer></v-spacer>
                    <v-btn variant="text" @click="deleteStoreDialog = false">Cancel</v-btn>
                    <v-btn 
                        variant="flat" 
                        :color="deleteOption === 'delete' ? 'error' : 'primary'" 
                        @click="deleteStore"
                    >
                        {{ deleteOption === 'remove' ? 'Remove Access' : 'Delete Permanently' }}
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <!-- Delete File Confirmation Dialog -->
        <v-dialog v-model="deleteFileDialog" max-width="450px">
            <v-card>
                <v-card-title class="text-h5">Delete File?</v-card-title>
                <v-card-text>
                    Are you sure you want to delete the file <strong>{{ fileToDelete?.file_name }}</strong>?
                    <br><br>
                    This will permanently delete all file metadata.
                </v-card-text>
                <v-card-actions>
                    <v-spacer></v-spacer>
                    <v-btn variant="text" @click="deleteFileDialog = false">Cancel</v-btn>
                    <v-btn variant="text" color="error" @click="deleteFile" :loading="isDeletingFile">Delete</v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <!-- View Description Dialog -->
        <v-dialog v-model="descriptionDialog" max-width="600px">
            <v-card>
                <v-card-title class="d-flex align-center">
                    <v-icon class="mr-2">mdi-file-document-outline</v-icon>
                    <span class="text-h6">File Description</span>
                    <v-spacer></v-spacer>
                    <v-btn icon variant="text" @click="descriptionDialog = false">
                        <v-icon>mdi-close</v-icon>
                    </v-btn>
                </v-card-title>
                <v-divider></v-divider>
                <v-card-text class="pa-6">
                    <div class="mb-4">
                        <strong>File Name:</strong> {{ selectedFileForDescription?.file_name }}
                    </div>
                    <div>
                        <strong>Description:</strong>
                        <p class="mt-2" style="white-space: pre-wrap;">{{ selectedFileForDescription?.description_text || 'No description available' }}</p>
                    </div>
                </v-card-text>
                <v-divider></v-divider>
                <v-card-actions>
                    <v-spacer></v-spacer>
                    <v-btn variant="text" @click="descriptionDialog = false">Close</v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <!-- Snackbar for notifications -->
        <v-snackbar v-model="snackbar" :color="snackbarColor" timeout="3000">
            {{ snackbarMessage }}
            <template v-slot:action="{ attrs }">
                <v-btn text v-bind="attrs" @click="snackbar = false">Close</v-btn>
            </template>
        </v-snackbar>
    </v-container>
</template>

<script>
import klcService from '@/klcService';

export default {
    name: 'DataStores',
    data() {
        return {
            dataStores: [],
            selectedStore: null,
            storeFiles: [],
            loadingFiles: false,
            showCreateForm: false,
            showImportForm: false,
            deleteStoreDialog: false,
            deleteFileDialog: false,
            descriptionDialog: false,
            newStoreName: '',
            newStoreDescription: '',
            customAttributes: [],
            uploadFiles: [],
            uploadFilesProgress: [], // Array of {fileName, progress, status, message, error, data}
            uploadProgress: 0,
            uploadStatus: '', // 'uploading', 'analyzing', 'vectorizing', 'storing'
            uploadStorage: 's3', // 's3' or 'local'
            uploadError: '',
            isUploading: false,
            isDragging: false,
            showUploadSection: false,
            dataTypes: [
                'Text',
                'Number',
                'Boolean',
                'Date'
            ],
            createStoreError: '',
            isCreatingStore: false,
            storeToDelete: null,
            fileToDelete: null,
            isDeletingFile: false,
            selectedFileForDescription: null,
            rules: {
                required: value => !!value || 'Required',
                storeName: value => {
                    const pattern = /^[a-zA-Z0-9_-]+$/;
                    return pattern.test(value) || 'Only letters, numbers, hyphens, and underscores allowed';
                },
                maxLength: v => !v || v.length <= 1000 || 'Description must not exceed 1000 characters'
            },
            // Import state
            importStep: 1, // 1: select stores, 2: select projects, 3: confirm
            allProjects: [],
            allDataStores: [],
            selectedStoresForImport: [],
            selectedTargetProjects: [],
            importSearch: '',
            projectSearch: '',
            loadingAllStores: false,
            importing: false,
            importResults: null,
            deleteOption: 'remove', // 'remove' or 'delete'
            searchText: '',
            fileSearchFilter: '',
            manageAttributesDialog: false,
            localCustomAttributes: [],
            originalCustomAttributes: [],
            editingAttributeIndex: null,
            currentAttribute: this.getEmptyAttribute(),
            // Edit data store state
            editDataStoreDialog: false,
            editingStore: null,
            editStoreName: '',
            editStoreDescription: '',
            isSavingEdit: false,
            snackbar: false,
            snackbarMessage: '',
            snackbarColor: 'success',
            // Attribute reprocessing state
            isReprocessing: false,
            reprocessingProgress: 0,
            reprocessingStatus: '',
            reprocessingMessage: '',
            reprocessingCurrentFile: '',
            reprocessingFileStatuses: {},
            reprocessingType: 'attributes', // 'attributes' or 'capabilities'
            dataStoreHeaders: [
                { title: 'Name', key: 'storeName', sortable: true, width: '20%' },
                { title: 'Files', key: 'fileCount', sortable: true, width: '10%' },
                { title: 'Description', key: 'description', sortable: true, width: '30%' },
                { title: 'Created', key: 'created_at', sortable: true, width: '15%' },
                { title: 'Modified', key: 'lastUpdated', sortable: true, width: '15%' },
                { title: 'Actions', key: 'actions', sortable: false, align: 'center', width: '10%' }
            ],
            fileHeaders: [
                { title: 'File Name', key: 'file_name', sortable: true, width: '25%' },
                { title: 'Type', key: 'file_type', sortable: true, width: '10%' },
                { title: 'Description (click to expand)', key: 'description_text', sortable: false, width: '30%' },
                { title: 'Custom Attributes', key: 'custom_attributes', sortable: false, width: '15%' },
                { title: 'Uploaded', key: 'createdAt', sortable: true, width: '12%' },
                { title: 'Remove', key: 'actions', sortable: false, align: 'center', width: '8%' }
            ]
        };
    },
    computed: {
        projectName() {
            return this.$store.state.projectName;
        },
        projectVersion() {
            return this.$store.state.projectVersion;
        },
        maxFileSizeMB() {
            return parseInt(process.env.VUE_APP_DATA_STORE_MAX_FILE_SIZE_MB || '100');
        },
        filteredDataStoresSearch() {
            if (!this.searchText) {
                return this.dataStores;
            }
            
            const searchLower = this.searchText.toLowerCase();
            return this.dataStores.filter(store => {
                return (
                    (store.storeName && store.storeName.toLowerCase().includes(searchLower)) ||
                    (store.description && store.description.toLowerCase().includes(searchLower))
                );
            });
        },
        filteredDataStores() {
            // If a store is selected, only show that store
            if (this.selectedStore) {
                return this.dataStores.filter(store => store.storeName === this.selectedStore.storeName);
            }
            // Otherwise show all stores
            return this.dataStores;
        },
        filteredAvailableStores() {
            // Filter to only show external stores (not already in current project)
            return this.allDataStores.filter(store => {
                const hasAccess = store.authorizedProjects && store.authorizedProjects.some(proj =>
                    proj.projectName === this.projectName &&
                    proj.projectVersion === this.projectVersion
                );
                return !hasAccess;
            });
        },
        filteredFiles() {
            if (!this.fileSearchFilter) {
                return this.storeFiles;
            }
            
            const searchLower = this.fileSearchFilter.toLowerCase();
            return this.storeFiles.filter(file => {
                return (
                    (file.file_name && file.file_name.toLowerCase().includes(searchLower)) ||
                    (file.description_text && file.description_text.toLowerCase().includes(searchLower)) ||
                    (file.file_type && file.file_type.toLowerCase().includes(searchLower))
                );
            });
        },
        isCreateFormValid() {
            // Check if all required fields are filled
            return !!(this.newStoreName && this.newStoreName.trim() && 
                     this.newStoreDescription && this.newStoreDescription.trim());
        },
        filteredProjects() {
            if (!this.projectSearch) return this.allProjects;
            const search = this.projectSearch.toLowerCase();
            return this.allProjects.filter(project =>
                project.name.toLowerCase().includes(search) ||
                (project.description && project.description.toLowerCase().includes(search))
            );
        },
        isCurrentProjectSelected() {
            return this.selectedTargetProjects.some(p => 
                p.projectName === this.projectName && 
                p.projectVersion === this.projectVersion
            );
        },
        currentProjectHasAccessToSelectedStores() {
            // Check if any selected store already has the current project in its authorizedProjects
            return this.selectedStoresForImport.some(store => 
                store.authorizedProjects && store.authorizedProjects.some(proj => 
                    proj.projectName === this.projectName && 
                    proj.projectVersion === this.projectVersion
                )
            );
        },
        availableProjects() {
            // Filter out projects that already have access to ALL selected stores
            return this.filteredProjects.filter(project => {
                // Check if this project already has access to ALL selected stores
                const hasAccessToAll = this.selectedStoresForImport.every(store => 
                    store.authorizedProjects && store.authorizedProjects.some(proj => 
                        proj.projectName === project.name && 
                        proj.projectVersion === project.version
                    )
                );
                
                // Only show if project doesn't have access to all stores
                return !hasAccessToAll;
            });
        },
        isAttributeFormValid() {
            // Check if required fields are filled
            return !!(
                this.currentAttribute.name && 
                this.currentAttribute.name.trim() &&
                this.currentAttribute.description && 
                this.currentAttribute.description.trim()
            );
        }
    },
    mounted() {
        if (this.projectName && this.projectVersion) {
            this.loadDataStores(this.projectName, this.projectVersion);
        }
    },
    watch: {
        projectName() {
            this.selectedStore = null;
            this.dataStores = [];
            if (this.projectName && this.projectVersion) {
                this.loadDataStores(this.projectName, this.projectVersion);
            }
        },
        projectVersion() {
            this.selectedStore = null;
            this.dataStores = [];
            if (this.projectName && this.projectVersion) {
                this.loadDataStores(this.projectName, this.projectVersion);
            }
        }
    },
    methods: {
        async loadDataStores(projectName, projectVersion) {
            try {
                const response = await klcService.getDataStores(projectName, projectVersion);
                if (response.success && response.data) {
                    this.dataStores = response.data;
                }
            } catch (error) {
                console.error('Error loading data stores:', error);
                this.dataStores = [];
            }
        },
        async selectStore(store) {
            this.selectedStore = store;
            if (store) {
                await this.loadStoreFiles(store.storeName);
                // Hide upload section by default if there are files (show file table instead)
                if (this.storeFiles.length > 0) {
                    this.showUploadSection = false;
                }
            } else {
                this.storeFiles = [];
            }
        },
        async loadStoreFiles(storeName) {
            this.loadingFiles = true;
            try {
                const response = await klcService.getDataStoreFiles(
                    this.projectName,
                    this.projectVersion,
                    storeName
                );
                if (response.success && response.data) {
                    this.storeFiles = response.data;
                } else {
                    this.storeFiles = [];
                }
            } catch (error) {
                console.error('Error loading store files:', error);
                this.storeFiles = [];
            } finally {
                this.loadingFiles = false;
            }
        },
        resetCreateForm() {
            this.newStoreName = '';
            this.newStoreDescription = '';
            this.customAttributes = [];
            this.localCustomAttributes = [];
            this.createStoreError = '';
            if (this.$refs.createStoreForm) {
                this.$refs.createStoreForm.reset();
            }
        },
        addAttribute() {
            this.customAttributes.push({
                name: '',
                dataType: 'Text',
                description: '',
                allowableValues: ''
            });
        },
        removeAttribute(index) {
            this.customAttributes.splice(index, 1);
        },
        cancelForms() {
            this.showCreateForm = false;
            this.showImportForm = false;
            this.resetCreateForm();
            this.resetImportForm();
        },
        switchDataStore() {
            this.selectedStore = null;
            this.storeFiles = [];
        },
        async createStore() {
            // Validate form
            const { valid } = await this.$refs.createStoreForm.validate();
            if (!valid) {
                return;
            }

            // Check if data store name already exists globally
            const storeNameLower = this.newStoreName.trim().toLowerCase();
            const existingStore = this.allDataStores.find(store => 
                store.storeName.toLowerCase() === storeNameLower
            );
            
            if (existingStore) {
                this.createStoreError = `A data store with the name "${this.newStoreName}" already exists. Please choose a different name.`;
                return;
            }

            this.isCreatingStore = true;
            this.createStoreError = '';

            const projectName = this.projectName;
            const projectVersion = this.projectVersion;
            
            // Format custom attributes for backend
            const formattedAttributes = this.localCustomAttributes.map(attr => ({
                name: attr.name,
                dataType: this.mapUserToPostgresDataType(attr.dataType),
                description: attr.description,
                allowableValues: attr.allowableValues
            }));
            
            try {
                const response = await klcService.createDataStore(
                    projectName,
                    projectVersion,
                    this.newStoreName,
                    this.newStoreDescription,
                    formattedAttributes
                );

                if (response.success) {
                    const createdStoreName = this.newStoreName;
                    
                    this.showSnackbar(`Data store: ${createdStoreName} was created successfully`, 'success');
                    
                    this.showCreateForm = false;
                    this.resetCreateForm();
                    await this.loadDataStores(projectName, projectVersion);
                    
                    // Automatically select the newly created store
                    const newStore = this.dataStores.find(store => store.storeName === createdStoreName);
                    if (newStore) {
                        await this.selectStore(newStore);
                    }
                } else {
                    this.createStoreError = response.error?.response?.data?.error || 'Failed to create data store';
                }
            } catch (error) {
                console.error('Error creating data store:', error);
                this.createStoreError = error.response?.data?.error || 'Failed to create data store';
            } finally {
                this.isCreatingStore = false;
            }
        },
        confirmDeleteStore(store) {
            this.storeToDelete = store;
            this.deleteOption = 'remove';
            this.deleteStoreDialog = true;
        },
        async deleteStore() {
            if (!this.storeToDelete) {
                return;
            }

            const projectName = this.projectName;
            const projectVersion = this.projectVersion;
            const storeName = this.storeToDelete.storeName;
            
            try {
                let response;
                if (this.deleteOption === 'remove') {
                    // Remove access from this project only
                    response = await klcService.removeDataStoreAccess(
                        projectName,
                        projectVersion,
                        storeName
                    );
                } else {
                    // Delete permanently
                    response = await klcService.deleteDataStore(
                        projectName,
                        projectVersion,
                        storeName
                    );
                }

                if (response.success) {
                    const actionText = this.deleteOption === 'remove' ? 'removed from project' : 'deleted permanently';
                    
                    this.showSnackbar(`Data store: ${storeName} was ${actionText} successfully`, 'success');
                    
                    this.deleteStoreDialog = false;
                    this.storeToDelete = null;
                    
                    if (this.selectedStore?.storeName === storeName) {
                        this.selectedStore = null;
                    }
                    
                    await this.loadDataStores(projectName, projectVersion);
                } else {
                    this.showSnackbar(`Failed to ${this.deleteOption === 'remove' ? 'remove' : 'delete'} data store`, 'error');
                }
            } catch (error) {
                console.error('Error with data store operation:', error);
                this.showSnackbar(`Failed to ${this.deleteOption === 'remove' ? 'remove' : 'delete'} data store`, 'error');
            }
        },

        triggerFileInput() {
            if (!this.isUploading && this.$refs.fileInput) {
                this.$refs.fileInput.click();
            }
        },
        focusUploadSection() {
            this.showUploadSection = true;
        },
        hideUploadSection() {
            this.showUploadSection = false;
            // Clear any selected files
            this.uploadFiles = [];
            this.uploadError = '';
            if (this.$refs.fileInput) {
                this.$refs.fileInput.value = '';
            }
        },
        selectFile(event) {
            const files = Array.from(event.target.files);
            for (const file of files) {
                this.validateAndAddFile(file);
            }
        },
        handleFileDrop(event) {
            this.isDragging = false;
            const files = Array.from(event.dataTransfer.files);
            for (const file of files) {
                this.validateAndAddFile(file);
            }
        },
        validateAndAddFile(file) {
            // Check file size
            const maxSize = this.maxFileSizeMB * 1024 * 1024;
            if (file.size > maxSize) {
                this.showSnackbar(`File "${file.name}" exceeds ${this.maxFileSizeMB}MB limit`, 'error');
                return;
            }
            
            // Check file type
            const allowedExtensions = ['.txt', '.csv', '.docx', '.json', '.xlsx', '.pdf'];
            const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
            if (!allowedExtensions.includes(fileExtension)) {
                this.showSnackbar(`File type "${fileExtension}" is not supported`, 'error');
                return;
            }
            
            // Check for duplicates
            if (this.uploadFiles.some(f => f.name === file.name)) {
                this.showSnackbar(`File "${file.name}" is already added`, 'success');
                return;
            }
            
            this.uploadFiles.push(file);
        },
        removeFile(index) {
            this.uploadFiles.splice(index, 1);
        },
        clearFiles() {
            this.uploadFiles = [];
            this.uploadError = '';
            if (this.$refs.fileInput) {
                this.$refs.fileInput.value = '';
            }
        },
        async uploadFileToStore() {
            if (this.uploadFiles.length === 0 || !this.selectedStore) {
                return;
            }

            this.isUploading = true;
            this.uploadError = '';
            this.uploadFilesProgress = [];

            const projectName = this.projectName;
            const projectVersion = this.projectVersion;
            const storeName = this.selectedStore.storeName;
            const totalFiles = this.uploadFiles.length;
            let successCount = 0;
            let failCount = 0;
            const failedFiles = [];

            // Initialize progress tracking for each file
            this.uploadFiles.forEach(file => {
                this.uploadFilesProgress.push({
                    fileName: file.name,
                    progress: 0,
                    status: 'waiting',
                    message: 'Waiting to upload',
                    error: null,
                    data: null
                });
            });

            try {
                // Upload all files in a single batch request (backend handles parallel processing)
                const countedFiles = new Set(); // Track files we've already counted
                
                await klcService.uploadFilesToDataStoreBatch(
                    projectName,
                    projectVersion,
                    storeName,
                    this.uploadFiles,
                    (progress, status, message, currentFile, fileStatuses) => {
                        // Update overall progress
                        if (fileStatuses) {
                            // Update each file's progress from fileStatuses
                            Object.keys(fileStatuses).forEach(fileName => {
                                const fileIndex = this.uploadFiles.findIndex(f => f.name === fileName);
                                if (fileIndex !== -1) {
                                    const fileProgress = this.uploadFilesProgress[fileIndex];
                                    const fileStatus = fileStatuses[fileName];
                                    fileProgress.progress = fileStatus.progress;
                                    fileProgress.status = fileStatus.status;
                                    fileProgress.message = fileStatus.message;
                                    
                                    // Only count each file once when it reaches complete/error status
                                    if (fileStatus.status === 'complete' && !countedFiles.has(fileName)) {
                                        successCount++;
                                        countedFiles.add(fileName);
                                    } else if (fileStatus.status === 'error' && !countedFiles.has(fileName)) {
                                        failCount++;
                                        failedFiles.push(fileName);
                                        countedFiles.add(fileName);
                                    }
                                }
                            });
                        }
                    }
                );
                
                // All uploads completed

                // Clear upload UI state before reloading files to prevent UI flash
                this.uploadFiles = [];
                this.uploadFilesProgress = [];
                this.showUploadSection = false;
                if (this.$refs.fileInput) {
                    this.$refs.fileInput.value = '';
                }

                // Refresh the data stores to update file count
                await this.loadDataStores(projectName, projectVersion);
                
                // Reload files for the selected store
                if (this.selectedStore) {
                    await this.loadStoreFiles(storeName);
                }
                
                // Show appropriate message
                if (failCount === 0) {
                    this.showSnackbar(`Successfully uploaded ${successCount} file${successCount !== 1 ? 's' : ''}`, 'success');
                } else if (successCount === 0) {
                    this.uploadError = `Failed to upload all files: ${failedFiles.join(', ')}`;
                } else {
                    this.showSnackbar(`Uploaded ${successCount} of ${totalFiles} files. Failed: ${failedFiles.join(', ')}`, 'success');
                }
            } catch (error) {
                console.error('Error uploading files:', error);
                this.uploadError = error.message || 'Failed to upload files';
            } finally {
                this.isUploading = false;
            }
        },
        getStatusMessage(status) {
            const messages = {
                'waiting': 'Waiting to upload',
                'parsing': 'Reading file content',
                'analyzing': 'AI generating description',
                'vectorizing': 'Creating embeddings',
                'uploading': 'Uploading to storage',
                'storing': 'Saving to database',
                'finalizing': 'Finalizing',
                'complete': 'Upload complete',
                'error': 'Upload failed'
            };
            return messages[status] || status;
        },
        getStatusIcon(status) {
            const icons = {
                'waiting': 'mdi-clock-outline',
                'parsing': 'mdi-file-search',
                'analyzing': 'mdi-robot',
                'vectorizing': 'mdi-vector-link',
                'uploading': 'mdi-cloud-upload',
                'storing': 'mdi-database',
                'finalizing': 'mdi-check-circle-outline',
                'complete': 'mdi-check-circle',
                'error': 'mdi-alert-circle'
            };
            return icons[status] || 'mdi-help-circle';
        },
        getReprocessingIcon(status) {
            const icons = {
                'starting': 'mdi-loading',
                'reprocessing': 'mdi-cog',
                'complete': 'mdi-check-circle',
                'error': 'mdi-alert-circle',
                'warning': 'mdi-alert'
            };
            return icons[status] || 'mdi-help-circle';
        },
        getStatusColor(status) {
            if (status === 'complete') return 'success';
            if (status === 'error') return 'error';
            if (status === 'waiting') return 'primary';
            return 'success';
        },
        getFileStatusColor(status) {
            if (status === 'complete') return 'success';
            if (status === 'error') return 'error';
            if (status === 'processing') return 'primary';
            if (status === 'pending') return 'grey';
            return 'grey';
        },
        getFileStatusIcon(status) {
            if (status === 'complete') return 'mdi-check-circle';
            if (status === 'error') return 'mdi-alert-circle';
            if (status === 'processing') return 'mdi-cog';
            if (status === 'pending') return 'mdi-clock-outline';
            return 'mdi-clock-outline';
        },
        getFileStatusTextClass(status) {
            if (status === 'complete') return 'text-success';
            if (status === 'error') return 'text-error';
            if (status === 'processing') return 'text-primary';
            if (status === 'pending') return 'text-medium-emphasis';
            return 'text-medium-emphasis';
        },
        confirmDeleteFile(file) {
            this.fileToDelete = file;
            this.deleteFileDialog = true;
        },
        async deleteFile() {
            if (!this.fileToDelete || !this.selectedStore) {
                return;
            }

            this.isDeletingFile = true;
            const projectName = this.projectName;
            const projectVersion = this.projectVersion;
            const storeName = this.selectedStore.storeName;
            const fileName = this.fileToDelete.file_name;
            
            try {
                const response = await klcService.deleteDataStoreFile(
                    projectName,
                    projectVersion,
                    storeName,
                    fileName
                );

                if (response.success) {
                    this.deleteFileDialog = false;
                    
                    // Refresh the data stores to update file count
                    await this.loadDataStores(projectName, projectVersion);
                    
                    // Reload files for the selected store
                    await this.loadStoreFiles(storeName);
                    
                    this.showSnackbar(`File: ${fileName} was deleted from ${storeName}`, 'success');
                    
                    this.fileToDelete = null;
                } else {
                    this.showSnackbar('Failed to delete file', 'error');
                }
            } catch (error) {
                console.error('Error deleting file:', error);
                this.showSnackbar(error.response?.data?.error || 'Failed to delete file', 'error');
            } finally {
                this.isDeletingFile = false;
            }
        },
        viewDescription(file) {
            this.selectedFileForDescription = file;
            this.descriptionDialog = true;
        },
        formatFileSize(bytes) {
            if (bytes === 0) return '0 Bytes';
            const k = 1024;
            const sizes = ['Bytes', 'KB', 'MB', 'GB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
        },
        formatDate(dateString) {
            if (!dateString) return 'N/A';
            const date = new Date(dateString);
            return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
        },
        getFileNameWithoutExtension(fileName) {
            if (!fileName) return '';
            const lastDotIndex = fileName.lastIndexOf('.');
            if (lastDotIndex === -1) return fileName;
            return fileName.substring(0, lastDotIndex);
        },
        // Custom Attributes Management
        getEmptyAttribute() {
            return {
                name: '',
                dataType: 'Text',
                description: '',
                allowableValuesStr: '',
                allowableValues: []
            };
        },
        openManageAttributesDialog() {
            this.editingAttributeIndex = null;
            this.currentAttribute = this.getEmptyAttribute();
            
            // Always reload fresh attributes from the store to ensure clean state
            if (this.selectedStore && this.selectedStore.customAttributesSchema) {
                this.localCustomAttributes = this.selectedStore.customAttributesSchema.map(attr => ({
                    name: attr.name,
                    dataType: this.mapPostgresToUserDataType(attr.datatype || 'TEXT'),
                    description: attr.description,
                    allowableValuesStr: attr.allowable_values ? attr.allowable_values.join(', ') : '',
                    allowableValues: attr.allowable_values || []
                }));
            } else {
                this.localCustomAttributes = [];
            }
            
            // Store original state for comparison
            this.originalCustomAttributes = JSON.parse(JSON.stringify(this.localCustomAttributes));
            
            // Open dialog after everything is set up
            this.manageAttributesDialog = true;
        },
        getAttributeStatus(attr) {
            // Find if this attribute existed in original
            const originalAttr = this.originalCustomAttributes.find(o => o.name === attr.name);
            
            if (!originalAttr) {
                return 'new';
            }
            
            // Check if any property changed
            const isUpdated = 
                originalAttr.dataType !== attr.dataType ||
                originalAttr.description !== attr.description ||
                originalAttr.allowableValuesStr !== attr.allowableValuesStr;
            
            return isUpdated ? 'updated' : 'unchanged';
        },
        getRemovedAttributes() {
            // Not used anymore - we show removed attributes inline with _removed flag
            return [];
        },
        revertAttribute(index) {
            // Revert an updated attribute to its original values
            const currentAttr = this.localCustomAttributes[index];
            const originalAttr = this.originalCustomAttributes.find(o => o.name === currentAttr.name);
            
            if (originalAttr) {
                // Replace with a deep copy of the original
                this.localCustomAttributes[index] = JSON.parse(JSON.stringify(originalAttr));
            }
        },
        restoreRemovedAttribute(index) {
            // Remove the _removed flag to restore the attribute
            this.localCustomAttributes[index]._removed = false;
        },
        closeManageAttributesDialog() {
            this.manageAttributesDialog = false;
            this.editingAttributeIndex = null;
            this.currentAttribute = this.getEmptyAttribute();
            
            if (!this.selectedStore) {
                this.localCustomAttributes = this.localCustomAttributes.filter(attr => !attr._removed);
            }
        },
        mapPostgresToUserDataType(pgType) {
            const mapping = {
                'TEXT': 'Text',
                'NUMERIC': 'Number',
                'BOOLEAN': 'Boolean',
                'TIMESTAMP': 'Date'
            };
            return mapping[pgType] || 'Text';
        },
        mapUserToPostgresDataType(userType) {
            const mapping = {
                'Text': 'TEXT',
                'Number': 'NUMERIC',
                'Boolean': 'BOOLEAN',
                'Date': 'TIMESTAMP'
            };
            return mapping[userType] || 'TEXT';
        },
        addNewAttribute() {
            this.editingAttributeIndex = -1;
            this.currentAttribute = this.getEmptyAttribute();
        },
        editAttribute(index) {
            this.editingAttributeIndex = index;
            const attr = this.localCustomAttributes[index];
            this.currentAttribute = {
                name: attr.name,
                dataType: attr.dataType,
                description: attr.description,
                allowableValuesStr: attr.allowableValuesStr,
                allowableValues: attr.allowableValues
            };
        },
        cancelAttributeEdit() {
            this.editingAttributeIndex = null;
            this.currentAttribute = this.getEmptyAttribute();
        },
        saveAttribute() {
            // Validation is handled by button disabled state
            // Parse allowable values
            const allowableValues = this.currentAttribute.allowableValuesStr
                ? this.currentAttribute.allowableValuesStr.split(',').map(v => v.trim()).filter(v => v)
                : [];

            const attribute = {
                name: this.currentAttribute.name.trim(),
                dataType: this.currentAttribute.dataType,
                description: this.currentAttribute.description.trim(),
                allowableValuesStr: this.currentAttribute.allowableValuesStr,
                allowableValues: allowableValues
            };

            if (this.editingAttributeIndex === -1) {
                // Add new
                this.localCustomAttributes.push(attribute);
            } else {
                // Update existing
                this.localCustomAttributes.splice(this.editingAttributeIndex, 1, attribute);
            }

            this.cancelAttributeEdit();
        },
        removeAttributeFromList(index) {
            // Mark as removed instead of actually removing from array
            // This keeps the attribute in its original position
            this.localCustomAttributes[index]._removed = true;
        },
        async saveAllAttributes() {
            // If no selected store, we're in create mode - just close the dialog
            if (!this.selectedStore) {
                this.closeManageAttributesDialog();
                return;
            }

            // Format attributes for backend, filtering out removed ones
            const formattedAttributes = this.localCustomAttributes
                .filter(attr => !attr._removed)
                .map(attr => ({
                    name: attr.name,
                    dataType: this.mapUserToPostgresDataType(attr.dataType),
                    description: attr.description,
                    allowableValues: attr.allowableValues
                }));

            try {
                // Close the dialog first
                this.closeManageAttributesDialog();
                
                // Start reprocessing with streaming progress
                this.isReprocessing = true;
                this.reprocessingType = 'attributes';
                this.reprocessingProgress = 0;
                this.reprocessingStatus = 'starting';
                this.reprocessingMessage = 'Initializing...';
                this.reprocessingCurrentFile = '';
                
                const response = await klcService.updateDataStoreAttributes(
                    this.projectName,
                    this.projectVersion,
                    this.selectedStore.storeName,
                    formattedAttributes,
                    (event) => {
                        // Update progress from SSE events
                        this.reprocessingProgress = event.progress;
                        this.reprocessingStatus = event.status;
                        this.reprocessingMessage = event.message || '';
                        this.reprocessingCurrentFile = event.currentFile || '';
                        if (event.fileStatuses) {
                            this.reprocessingFileStatuses = event.fileStatuses;
                        }
                    }
                );

                if (response.success) {
                    this.showSnackbar('Custom attributes updated successfully', 'success');
                    
                    // Reload data stores and files to show updated attributes
                    await this.loadDataStores(this.projectName, this.projectVersion);
                    await this.loadStoreFiles(this.selectedStore.storeName);
                    
                    // Update the selected store reference
                    const updatedStore = this.dataStores.find(s => s.storeName === this.selectedStore.storeName);
                    if (updatedStore) {
                        this.selectedStore = updatedStore;
                    }
                } else {
                    this.showSnackbar(response.error?.response?.data?.error || 'Failed to update custom attributes', 'error');
                }
            } catch (error) {
                console.error('Error updating custom attributes:', error);
                this.showSnackbar(error.response?.data?.error || 'Failed to update custom attributes', 'error');
            } finally {
                this.isReprocessing = false;
                this.reprocessingProgress = 0;
                this.reprocessingStatus = '';
                this.reprocessingMessage = '';
                this.reprocessingCurrentFile = '';
                this.reprocessingFileStatuses = {};
            }
        },
        // Edit Data Store methods
        editDataStore(store) {
            this.editingStore = store;
            this.editStoreName = store.storeName;
            this.editStoreDescription = store.description || '';
            this.editDataStoreDialog = true;
        },
        cancelDataStoreEdit() {
            this.editDataStoreDialog = false;
            this.editingStore = null;
            this.editStoreName = '';
            this.editStoreDescription = '';
        },
        async saveDataStoreEdit() {
            if (!this.editStoreDescription || !this.editStoreDescription.trim()) {
                return;
            }

            this.isSavingEdit = true;

            try {
                const descResponse = await klcService.updateDataStoreDescription(
                    this.projectName,
                    this.projectVersion,
                    this.editStoreName,
                    this.editStoreDescription
                );

                if (!descResponse.success) {
                    throw new Error(descResponse.error || 'Failed to update data store');
                }

                this.showSnackbar('Data store updated successfully', 'success');

                // Reload data stores list
                await this.loadDataStores(this.projectName, this.projectVersion);

                // Update selected store if it was the one being edited
                if (this.selectedStore && this.selectedStore.storeName === this.editStoreName) {
                    const updatedStore = this.dataStores.find(s => s.storeName === this.editStoreName);
                    if (updatedStore) {
                        this.selectedStore = updatedStore;
                    }
                }

                this.cancelDataStoreEdit();

            } catch (error) {
                console.error('Error updating data store:', error);
                this.showSnackbar(error.message || 'Failed to update data store', 'error');
            } finally {
                this.isSavingEdit = false;
            }
        },
        openManageAttributesDialogFromCreate() {
            // Open the manage attributes dialog from create form
            // Don't reset localCustomAttributes - they should persist
            this.editingAttributeIndex = null;
            this.currentAttribute = this.getEmptyAttribute();
            this.manageAttributesDialog = true;
            
            // Store original state for comparison
            this.originalCustomAttributes = JSON.parse(JSON.stringify(this.localCustomAttributes));
        },
        // Create and Import methods
        async openCreateForm() {
            this.showCreateForm = true;
            // Initialize empty custom attributes for new store
            this.localCustomAttributes = [];
            // Load all data stores to validate uniqueness
            try {
                const storesResponse = await klcService.getAllDataStores();
                if (storesResponse.success && storesResponse.data) {
                    this.allDataStores = storesResponse.data;
                }
            } catch (error) {
                console.error('Error loading data stores for validation:', error);
            }
        },
        async openImportForm() {
            this.showImportForm = true;
            this.importStep = 1;
            this.selectedStoresForImport = [];
            this.selectedTargetProjects = [];
            this.importSearch = '';
            this.projectSearch = '';
            this.importResults = null;
            await this.loadAllProjectsAndStores();
        },
        closeImportForm() {
            this.showImportForm = false;
            this.resetImportForm();
            // Reload data stores to show new imports
            if (this.projectName && this.projectVersion) {
                this.loadDataStores(this.projectName, this.projectVersion);
            }
        },
        resetImportForm() {
            this.importStep = 1;
            this.selectedStoresForImport = [];
            this.selectedTargetProjects = [];
            this.allProjects = [];
            this.allDataStores = [];
            this.importSearch = '';
            this.projectSearch = '';
            this.importResults = null;
        },
        async loadAllProjectsAndStores() {
            this.loadingAllStores = true;
            try {
                // Load all projects
                const projectsResponse = await klcService.getProjectList();
                if (projectsResponse.success && projectsResponse.data) {
                    this.allProjects = projectsResponse.data;
                }
                
                // Load all data stores across all projects
                const storesResponse = await klcService.getAllDataStores();
                if (storesResponse.success && storesResponse.data) {
                    this.allDataStores = storesResponse.data;
                }
            } catch (error) {
                console.error('Error loading projects and stores:', error);
                this.showSnackbar('Failed to load projects and data stores', 'error');
            } finally {
                this.loadingAllStores = false;
            }
        },
        isStoreSelected(store) {
            return this.selectedStoresForImport.some(s => 
                s.storeName === store.storeName && 
                s.projectName === store.projectName && 
                s.projectVersion === store.projectVersion
            );
        },
        toggleStoreSelection(store) {
            const index = this.selectedStoresForImport.findIndex(s => 
                s.storeName === store.storeName && 
                s.projectName === store.projectName && 
                s.projectVersion === store.projectVersion
            );
            if (index >= 0) {
                this.selectedStoresForImport.splice(index, 1);
            } else {
                this.selectedStoresForImport.push(store);
            }
        },
        isProjectSelected(project) {
            return this.selectedTargetProjects.some(p => 
                p.projectName === project.name && 
                p.projectVersion === project.version
            );
        },
        toggleProjectSelection(project) {
            const index = this.selectedTargetProjects.findIndex(p => 
                p.projectName === project.name && 
                p.projectVersion === project.version
            );
            if (index >= 0) {
                this.selectedTargetProjects.splice(index, 1);
            } else {
                this.selectedTargetProjects.push({
                    projectName: project.name,
                    projectVersion: project.version
                });
            }
        },
        isProjectDisabled(project) {
            // Disable if this project is a source project for any selected store
            return this.selectedStoresForImport.some(store => 
                store.projectName === project.name && 
                store.projectVersion === project.version
            );
        },
        toggleCurrentProject() {
            const currentProject = {
                projectName: this.projectName,
                projectVersion: this.projectVersion
            };
            const index = this.selectedTargetProjects.findIndex(p => 
                p.projectName === currentProject.projectName && 
                p.projectVersion === currentProject.projectVersion
            );
            if (index >= 0) {
                this.selectedTargetProjects.splice(index, 1);
            } else {
                this.selectedTargetProjects.push(currentProject);
            }
        },
        async executeImport() {
            this.importing = true;
            this.importResults = {
                success: [],
                failed: []
            };
            
            try {
                // Transform data and filter out stores that already have access to current project
                // Backend expects: [{ storeName, targetProjects: [{projectName, projectVersion}] }]
                const imports = this.selectedStoresForImport
                    .filter(store => {
                        // Filter out stores that already have access to current project
                        const alreadyHasAccess = store.authorizedProjects && store.authorizedProjects.some(authProj => 
                            authProj.projectName === this.projectName && 
                            authProj.projectVersion === this.projectVersion
                        );
                        return !alreadyHasAccess;
                    })
                    .map(store => ({
                        storeName: store.storeName,
                        targetProjects: [{
                            projectName: this.projectName,
                            projectVersion: this.projectVersion
                        }]
                    }));
                
                // Check if there's anything to import
                if (imports.length === 0) {
                    this.importResults.failed.push({
                        storeName: 'All selected stores',
                        targetProject: this.projectName,
                        targetVersion: this.projectVersion,
                        error: 'All selected stores already have access to the current project. No imports needed.'
                    });
                    this.importing = false;
                    return;
                }
                
                const response = await klcService.importDataStores(imports);
                
                if (response.success) {
                    // Transform backend response to frontend format
                    const results = response.data.results || [];
                    
                    if (!Array.isArray(results)) {
                        console.error('Invalid results format:', results);
                        throw new Error('Invalid response format from server');
                    }
                    
                    this.importResults = {
                        success: [],
                        failed: []
                    };
                    
                    results.forEach(result => {
                        if (result.successful && Array.isArray(result.successful)) {
                            result.successful.forEach(proj => {
                                this.importResults.success.push({
                                    storeName: result.storeName,
                                    targetProject: proj.projectName,
                                    targetVersion: proj.projectVersion
                                });
                            });
                        }
                        if (result.failed && Array.isArray(result.failed)) {
                            result.failed.forEach(proj => {
                                this.importResults.failed.push({
                                    storeName: result.storeName,
                                    targetProject: proj.projectName,
                                    targetVersion: proj.projectVersion,
                                    error: proj.error
                                });
                            });
                        }
                    });
                    
                    // Refresh current project's stores
                    await this.loadDataStores(this.projectName, this.projectVersion);
                    
                    const totalSuccess = this.importResults.success.length;
                    const totalFailed = this.importResults.failed.length;
                    
                    if (totalFailed === 0) {
                        this.showSnackbar(`Successfully imported ${totalSuccess} data store${totalSuccess !== 1 ? 's' : ''}`, 'success');
                    } else {
                        this.showSnackbar(`Imported ${totalSuccess} of ${totalSuccess + totalFailed} data stores`, 'success');
                    }
                } else {
                    this.showSnackbar('Import failed', 'error');
                }
            } catch (error) {
                console.error('Error importing data stores:', error);
                this.showSnackbar(error.response?.data?.error || 'Failed to import data stores', 'error');
            } finally {
                this.importing = false;
            }
        },
        showSnackbar(message, color = 'success') {
            this.snackbarMessage = message;
            this.snackbarColor = color;
            this.snackbar = true;
        }
    }
};
</script>

<style scoped>
.form-container {
    display: flex;
    justify-content: center;
    width: 100%;
}

.form-wrapper {
    width: 100%;
    max-width: 700px;
}

/* Enable text wrapping in data stores table cells */
.datastores-table :deep(td) {
    white-space: normal !important;
    word-wrap: break-word !important;
    overflow-wrap: break-word !important;
    max-width: 300px;
}

.datastores-table :deep(th) {
    white-space: normal !important;
}

.selected-row {
    background-color: rgba(var(--v-theme-primary), 0.1);
}

.selected-row:hover {
    background-color: rgba(var(--v-theme-primary), 0.15) !important;
}

.custom-attributes-table {
    border: 1px solid rgba(0, 0, 0, 0.12);
    border-radius: 4px;
    overflow: hidden;
}

.custom-attributes-table :deep(thead) {
    background-color: rgba(0, 0, 0, 0.05);
}

.custom-attributes-table :deep(th) {
    font-weight: 600 !important;
    font-size: 0.875rem !important;
    padding: 12px 8px !important;
}

.custom-attributes-table :deep(td) {
    font-size: 0.875rem !important;
    padding: 8px !important;
}

.v-theme--dark .custom-attributes-table {
    border-color: rgba(255, 255, 255, 0.12);
}

.v-theme--dark .custom-attributes-table :deep(thead) {
    background-color: rgba(255, 255, 255, 0.05);
}

.file-drop-zone {
    border: 2px dashed rgba(0, 0, 0, 0.3);
    border-radius: 8px;
    padding: 48px 24px;
    cursor: pointer;
    transition: all 0.3s ease;
    background-color: rgba(0, 0, 0, 0.02);
}

.file-drop-zone:hover {
    border-color: rgb(var(--v-theme-primary));
    background-color: rgba(var(--v-theme-primary), 0.05);
}

.file-drop-active {
    border-color: rgb(var(--v-theme-primary));
    background-color: rgba(var(--v-theme-primary), 0.1);
    transform: scale(1.02);
}

.file-selected {
    border-color: rgb(var(--v-theme-success));
    background-color: rgba(var(--v-theme-success), 0.05);
}

.v-theme--dark .file-drop-zone {
    border-color: rgba(255, 255, 255, 0.3);
    background-color: rgba(255, 255, 255, 0.02);
}

.v-theme--dark .file-drop-zone:hover {
    background-color: rgba(var(--v-theme-primary), 0.1);
}

/* Cursor pointer for clickable table rows */
.cursor-pointer :deep(tbody tr) {
    cursor: pointer;
}

.cursor-pointer :deep(tbody tr:hover) {
    background-color: rgba(0, 0, 0, 0.04);
}

.v-theme--dark .cursor-pointer :deep(tbody tr:hover) {
    background-color: rgba(255, 255, 255, 0.08);
}

/* Rotating Icon Animation for Upload Progress */
.rotating-icon {
    animation: rotate 2s linear infinite;
}

@keyframes rotate {
    from {
        transform: rotate(0deg);
    }
    to {
        transform: rotate(360deg);
    }
}

/* File Status Grid for Parallel Processing */
.file-status-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 12px;
    max-height: 300px;
    overflow-y: auto;
}

.file-status-card {
    padding: 12px;
    border: 1px solid rgba(0, 0, 0, 0.12);
    border-radius: 8px;
    background-color: rgba(0, 0, 0, 0.02);
    transition: all 0.2s ease;
}

.file-status-card:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    transform: translateY(-1px);
}

.v-theme--dark .file-status-card {
    border-color: rgba(255, 255, 255, 0.12);
    background-color: rgba(255, 255, 255, 0.02);
}

.v-theme--dark .file-status-card:hover {
    box-shadow: 0 2px 8px rgba(255, 255, 255, 0.1);
}

/* Import Graph View Styles */
.import-graph-container {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 24px 0;
    min-height: 300px;
}

.graph-column {
    flex: 1;
    display: flex;
    flex-direction: column;
}

.graph-items {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow-y: auto;
    max-height: 400px;
    padding: 4px;
}

.graph-node {
    transition: all 0.2s ease;
}

.graph-node:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
}

.store-node {
    border-left: 3px solid rgb(var(--v-theme-primary));
}

.project-node {
    border-left: 3px solid rgba(0, 0, 0, 0.12);
}

.v-theme--dark .project-node {
    border-left: 3px solid rgba(255, 255, 255, 0.12);
}

.graph-arrow {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0 16px;
}

@media (max-width: 768px) {
    .import-graph-container {
        flex-direction: column;
    }

    .graph-arrow {
        transform: rotate(90deg);
        padding: 16px 0;
    }

    .graph-items {
        max-height: 200px;
    }
}

/* Custom Attributes Tiles */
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

/* Custom Attributes Dialog */
.attribute-item {
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.border-sm-no-bottom {
    border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
    border-bottom: none;
    border-radius: 4px 4px 0 0;
}

/* Files Table - Force truncation on description column */
.files-table :deep(table) {
    table-layout: fixed;
    width: 100%;
}

.files-table :deep(td),
.files-table :deep(th) {
    overflow: hidden;
    text-overflow: ellipsis;
}

.menu-item-small :deep(.v-list-item-title) {
    font-size: 0.875rem;
}
</style>

