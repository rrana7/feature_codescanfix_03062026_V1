<template>
    <v-container fluid class="pt-4 px-4 pb-2 dashboard-container">
        <v-row>
            <v-col>
                <!-- Empty State (No Dashboards) -->
                <div v-if="!viewMode && !createMode && !editMode && dashboards.length === 0"
                    class="d-flex flex-column align-center justify-center" style="min-height: 500px;">
                    <v-icon size="100" color="grey-lighten-1" class="mb-6">mdi-view-dashboard-outline</v-icon>
                    <h3 class="text-h5 text-grey mb-3">No Dashboards Available</h3>
                    <p class="text-body-1 text-grey mb-6">Create your first dashboard to visualize and query your data
                    </p>
                    <v-menu>
                        <template v-slot:activator="{ props }">
                            <v-btn v-bind="props" color="primary" size="large" variant="flat" prepend-icon="mdi-plus">
                                Create Dashboard
                                <v-icon end size="large">mdi-chevron-down</v-icon>
                            </v-btn>
                        </template>
                        <v-list density="compact">
                            <v-list-item @click="openCreateDialog" class="menu-item-small">
                                <template v-slot:prepend>
                                    <v-icon size="large">mdi-file-plus-outline</v-icon>
                                </template>
                                <v-list-item-title>Create from Scratch</v-list-item-title>
                            </v-list-item>
                            <v-list-item @click="triggerImport" class="menu-item-small">
                                <template v-slot:prepend>
                                    <v-icon size="large">mdi-upload</v-icon>
                                </template>
                                <v-list-item-title>Import from JSON</v-list-item-title>
                            </v-list-item>
                        </v-list>
                    </v-menu>
                </div>

                <!-- Create/Edit Form View -->
                <div v-else-if="!viewMode && (createMode || editMode)" class="form-container">
                    <div class="form-wrapper">
                        <div class="d-flex align-center mb-2">
                            <v-btn icon variant="text" @click="cancelForm" class="mr-2">
                                <v-icon>mdi-arrow-left</v-icon>
                            </v-btn>
                            <h2 class="text-h5">{{ editMode ? 'Edit Dashboard' : 'Create Dashboard' }}</h2>
                        </div>
                        <DashboardForm :dashboard="currentDashboard" :credentials-list="credentialsList"
                            :is-edit-mode="editMode" @update:dashboard="currentDashboard = $event" @save="saveDashboard"
                            @cancel="cancelForm" @validation-error="showSnackbar($event, 'error')"
                            ref="dashboardForm" />
                    </div>
                </div>

                <!-- Dashboards List View -->
                <div v-else-if="!viewMode">
                    <h1 class="text-h4 mb-2">My Dashboards</h1>
                    <p class="text-body-1 text-grey mb-8">Create and manage dashboards to visualize data. Filter, view,
                        and edit your
                        dashboards below.</p>

                    <div class="px-2 pt-0 pb-4">
                        <v-row>
                            <v-col cols="6">
                                <v-text-field v-model="searchText" label="Search" prepend-inner-icon="mdi-magnify"
                                    variant="outlined" hide-details single-line clearable
                                    density="compact"></v-text-field>
                            </v-col>
                            <v-col cols="6" class="d-flex justify-end align-center">
                                <v-menu>
                                    <template v-slot:activator="{ props }">
                                        <v-btn v-bind="props" variant="plain" density="comfortable" size="small"
                                            prepend-icon="mdi-plus">
                                            Create Dashboard
                                            <v-icon end size="small">mdi-chevron-down</v-icon>
                                        </v-btn>
                                    </template>
                                    <v-list density="compact">
                                        <v-list-item @click="openCreateDialog" class="menu-item-small">
                                            <template v-slot:prepend>
                                                <v-icon size="small">mdi-file-plus-outline</v-icon>
                                            </template>
                                            <v-list-item-title>Create from Scratch</v-list-item-title>
                                        </v-list-item>
                                        <v-list-item @click="triggerImport" class="menu-item-small">
                                            <template v-slot:prepend>
                                                <v-icon size="small">mdi-upload</v-icon>
                                            </template>
                                            <v-list-item-title>Import from JSON</v-list-item-title>
                                        </v-list-item>
                                    </v-list>
                                </v-menu>
                            </v-col>
                        </v-row>
                    </div>

                    <DashboardList :dashboards="filteredDashboards" @view="viewDashboard" @edit="editDashboard"
                        @delete="confirmDelete" />
                </div>

                <!-- View Mode - Dashboard Results -->
                <v-card v-else variant="flat">
                    <DashboardViewer :dashboard="currentDashboard" :results="dashboardResults" :loading="loading"
                        :error="error" @close="closeViewMode" @refresh="executeDashboardQuery"
                        @clear-error="error = null" @configure="configureDashboard"
                        @mappings-updated="handleMappingsUpdated" />
                </v-card>
            </v-col>
        </v-row>

        <!-- Hidden file input for importing dashboards -->
        <input ref="importFileInput" type="file" accept=".json" style="display: none"
            @change="handleFileImport" />

        <!-- Delete Confirmation Dialog -->
        <v-dialog v-model="deleteDialog" max-width="450px">
            <v-card>
                <v-card-title class="text-h5">Delete Dashboard?</v-card-title>
                <v-card-text>
                    Are you sure you want to delete the dashboard
                    <strong>{{ dashboardToDelete?.dashboardName }}</strong>?
                    This action cannot be undone.
                </v-card-text>
                <v-card-actions>
                    <v-spacer></v-spacer>
                    <v-btn variant="text" @click="deleteDialog = false">Cancel</v-btn>
                    <v-btn variant="text" @click="deleteDashboard">Delete</v-btn>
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
import DashboardList from '@/components/Dashboards/DashboardList.vue';
import DashboardForm from '@/components/Dashboards/DashboardForm.vue';
import DashboardViewer from '@/components/Dashboards/DashboardViewer.vue';

export default {
    name: 'Dashboards',
    components: {
        DashboardList,
        DashboardForm,
        DashboardViewer
    },
    data() {
        return {
            dashboards: [],
            currentDashboard: this.getEmptyDashboard(),
            credentialsList: [],
            createMode: false,
            editMode: false,
            viewMode: false,
            returnToViewMode: false, // Track if we should return to view mode after form
            formValid: false,
            deleteDialog: false,
            dashboardToDelete: null,
            dashboardResults: null,
            loading: false,
            error: null,
            snackbar: false,
            snackbarMessage: '',
            snackbarColor: 'success',
            searchText: ''
        };
    },
    computed: {
        filteredDashboards() {
            if (!this.searchText) {
                return this.dashboards;
            }

            const searchLower = this.searchText.toLowerCase();
            return this.dashboards.filter(dashboard => {
                return (
                    (dashboard.dashboardName && dashboard.dashboardName.toLowerCase().includes(searchLower)) ||
                    (dashboard.description && dashboard.description.toLowerCase().includes(searchLower)) ||
                    (dashboard.dataSource && dashboard.dataSource.toLowerCase().includes(searchLower)) ||
                    (dashboard.config?.databaseName && dashboard.config.databaseName.toLowerCase().includes(searchLower))
                );
            });
        }
    },
    async mounted() {
        await this.loadDashboards();
        await this.loadCredentials();
    },
    methods: {
        getEmptyDashboard() {
            return {
                dashboardName: '',
                description: '',
                dataSource: '',
                columnMappings: [],
                config: {
                    databaseName: '',
                    tableName: '',
                    sqlQuery: '',
                    credentials: '',
                    workgroup: '',
                    crossAccountRoleArn: ''
                }
            };
        },
        async loadDashboards() {
            const result = await klcService.getDashboardsList();
            if (result.success) {
                this.dashboards = result.data;
            } else {
                this.showSnackbar('Failed to load dashboards', 'error');
            }
        },
        async loadCredentials() {
            const result = await klcService.getCredentialsList();
            if (result.success) {
                this.credentialsList = result.data.filter(c => c.type === 'aws');
            }
        },
        openCreateDialog() {
            this.createMode = true;
            this.currentDashboard = this.getEmptyDashboard();
        },
        editDashboard(dashboard) {
            this.editMode = true;
            this.currentDashboard = { ...dashboard };
        },
        async viewDashboard(dashboard) {
            this.currentDashboard = { ...dashboard };
            this.viewMode = true;
            this.dashboardResults = null;
            this.error = null;
            await this.executeDashboardQuery();
        },
        closeViewMode() {
            this.viewMode = false;
            this.returnToViewMode = false;
            this.dashboardResults = null;
            this.error = null;
            this.currentDashboard = this.getEmptyDashboard();
        },
        configureDashboard(dashboard) {
            // Switch from view mode to edit mode
            this.viewMode = false;
            this.editMode = true;
            this.returnToViewMode = true;
            this.currentDashboard = { ...dashboard };
        },
        async handleMappingsUpdated(mappings) {
            // Reload the current dashboard to get the updated data from backend
            if (this.currentDashboard && this.currentDashboard.dashboardId) {
                await this.loadDashboards();
                const updatedDashboard = this.dashboards.find(d => d.dashboardId === this.currentDashboard.dashboardId);
                if (updatedDashboard) {
                    this.currentDashboard = { ...updatedDashboard };
                }
            }
        },
        async executeDashboardQuery() {
            this.loading = true;
            this.error = null;
            try {
                const result = await klcService.executeDashboard(this.currentDashboard.dashboardId);
                if (result.success) {
                    this.dashboardResults = result.data;
                } else {
                    this.error = result.error?.response?.data?.error || 'Failed to execute dashboard query';
                }
            } catch (err) {
                this.error = 'An unexpected error occurred while executing the query';
            } finally {
                this.loading = false;
            }
        },
        cancelForm() {
            this.createMode = false;
            this.editMode = false;

            // If we came from view mode, return to it
            if (this.returnToViewMode) {
                this.viewMode = true;
                this.returnToViewMode = false;
            } else {
                // Otherwise, clear and return to list
                this.currentDashboard = this.getEmptyDashboard();
            }

            if (this.$refs.dashboardForm) {
                this.$refs.dashboardForm.resetValidation();
            }
        },
        async saveDashboard(dashboard) {
            let result;
            if (this.editMode) {
                result = await klcService.updateDashboard(
                    dashboard.dashboardId,
                    dashboard
                );
            } else {
                result = await klcService.createDashboard(dashboard);
            }

            if (result.success) {
                this.showSnackbar(
                    `Dashboard ${this.editMode ? 'updated' : 'created'} successfully`,
                    'success'
                );

                // If returning to view mode, reload the dashboard data
                if (this.returnToViewMode) {
                    await this.loadDashboards();
                    // Find the updated dashboard
                    const updatedDashboard = this.dashboards.find(d => d.dashboardId === dashboard.dashboardId);
                    if (updatedDashboard) {
                        this.currentDashboard = { ...updatedDashboard };
                    }
                }

                this.cancelForm();

                // Only reload if not going back to view mode (already reloaded above)
                if (!this.viewMode) {
                    await this.loadDashboards();
                }
            } else {
                this.showSnackbar(
                    result.error?.response?.data?.error || 'Failed to save dashboard',
                    'error'
                );
            }
        },
        confirmDelete(dashboard) {
            this.dashboardToDelete = dashboard;
            this.deleteDialog = true;
        },
        async deleteDashboard() {
            const result = await klcService.deleteDashboard(this.dashboardToDelete.dashboardId);
            if (result.success) {
                this.showSnackbar('Dashboard deleted successfully', 'success');
                await this.loadDashboards();
            } else {
                this.showSnackbar('Failed to delete dashboard', 'error');
            }
            this.deleteDialog = false;
            this.dashboardToDelete = null;
        },

        showSnackbar(message, color = 'success') {
            this.snackbarMessage = message;
            this.snackbarColor = color;
            this.snackbar = true;
        },
        triggerImport() {
            this.$refs.importFileInput.click();
        },
        async handleFileImport(event) {
            const file = event.target.files[0];
            if (!file) return;

            try {
                const fileContent = await this.readFileAsText(file);
                const dashboardData = JSON.parse(fileContent);

                // Validate required fields
                if (!dashboardData.dashboardName || !dashboardData.dataSource) {
                    throw new Error('Invalid dashboard file: missing required fields');
                }

                // Call importDashboard with the parsed data
                await this.importDashboard(dashboardData);

                // Reset file input
                event.target.value = '';
            } catch (error) {
                console.error('Error importing dashboard:', error);
                this.showSnackbar(`Failed to import dashboard: ${error.message}`, 'error');
                event.target.value = '';
            }
        },
        readFileAsText(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result);
                reader.onerror = (e) => reject(new Error('Failed to read file'));
                reader.readAsText(file);
            });
        },
        async importDashboard(dashboardData) {
            // Directly create the dashboard from imported data
            const dashboardToCreate = {
                dashboardName: dashboardData.dashboardName,
                description: dashboardData.description || '',
                dataSource: dashboardData.dataSource,
                config: {
                    databaseName: dashboardData.config?.databaseName || '',
                    tableName: dashboardData.config?.tableName || '',
                    sqlQuery: dashboardData.config?.sqlQuery || '',
                    credentials: dashboardData.config?.credentials || '',
                    workgroup: dashboardData.config?.workgroup || '',
                    crossAccountRoleArn: dashboardData.config?.crossAccountRoleArn || ''
                }
            };

            try {
                // First create the dashboard
                const createResult = await klcService.createDashboard(dashboardToCreate);

                if (!createResult.success) {
                    this.showSnackbar(
                        createResult.error?.response?.data?.error || 'Failed to import dashboard',
                        'error'
                    );
                    return;
                }

                // If tiles or columnMappings exist, update the dashboard with them
                if ((dashboardData.tiles && dashboardData.tiles.length > 0) ||
                    (dashboardData.columnMappings && dashboardData.columnMappings.length > 0)) {

                    const dashboardId = createResult.data.dashboardId;
                    const updateData = {
                        ...dashboardToCreate,
                        dashboardId: dashboardId,
                        tiles: dashboardData.tiles || [],
                        columnMappings: dashboardData.columnMappings || []
                    };

                    const updateResult = await klcService.updateDashboard(dashboardId, updateData);

                    if (!updateResult.success) {
                        console.warn('Dashboard created but failed to update tiles/mappings:', updateResult.error);
                    }
                }

                this.showSnackbar('Dashboard imported successfully', 'success');
                await this.loadDashboards();

            } catch (error) {
                console.error('Error importing dashboard:', error);
                this.showSnackbar('An unexpected error occurred while importing', 'error');
            }
        }
    }
}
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
    /* padding-bottom: 80px; */
}

.menu-item-small :deep(.v-list-item-title) {
    font-size: 0.875rem;
}
</style>
