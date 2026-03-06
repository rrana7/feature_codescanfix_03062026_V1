<template>
<div v-show="$store.state.dataFlowName">
    <v-card class="mb-2" variant="text">
        <v-card-title data-cy="dataflow-title" class="d-flex align-center">
            {{ $store.state.dataFlowName }}

            <v-chip v-if="hasUnsavedChanges" color="primary" size="small" class="ml-3" variant="flat" border style="font-family: Roboto, sans-serif;">
                <v-icon size="16" class="mr-2">mdi-content-save-alert-outline</v-icon>
                Unsaved Changes
                <v-tooltip text="Discard Changes">
                    <template v-slot:activator="{ props }">
                        <v-btn
                            v-bind="props"
                            icon
                            size="x-small"
                            variant="text"
                            color="error"
                            class="ml-2"
                            @click.stop="discardChanges"
                        >
                            <v-icon size="16">mdi-undo-variant</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </v-chip>

            <!-- Success alert -->
            <v-alert v-if="showSuccessAlert" class="ml-3 text-caption" density="compact" :text="successAlertText" type="success" style="max-width: fit-content; font-size: 0.75rem; padding: 4px 8px;"></v-alert>

            <!-- Validation alert for issues -->
            <v-alert v-if="showValidationAlert" class="ml-3" density="compact" :text="validationAlertText" type="error" style="max-width: 600px; font-size: 0.875rem; padding: 8px 12px; white-space: normal;"></v-alert>

            <v-spacer></v-spacer>

            <v-tooltip text="Close Flow">
                <template v-slot:activator="{ props }">
                    <v-btn v-bind="props" icon size="small" variant="tonal" @click="closeDataFlow">
                        <v-icon>mdi-close</v-icon>
                    </v-btn>
                </template>
            </v-tooltip>
        </v-card-title>
    </v-card>
    <v-card class="mx-4 mb-4" variant="text">
        <v-row align="center">
            <v-col cols="auto" class="py-4">
                <!-- Dynamically rendered toolbar buttons based on user preferences -->
                <template v-for="buttonId in visibleToolbarButtons" :key="buttonId">
                    <!-- Run Flow -->
                    <v-tooltip v-if="buttonId === 'run'" text="Run Flow">
                        <template v-slot:activator="{ props: runFlowProps }">
                            <v-btn data-cy="execute-flow" class="mr-4" v-bind="runFlowProps" @click="runFlow()" variant="tonal">
                                <v-icon>mdi-play-circle-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Save Flow -->
                    <v-tooltip v-if="buttonId === 'save' && canUpdate" text="Save Flow">
                        <template v-slot:activator="{ props: saveDataFlowProps }">
                            <v-btn data-cy="save-flow" class="mr-4" v-bind="saveDataFlowProps" @click="saveDataFlow(false)" variant="tonal">
                                <v-icon>mdi-content-save-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Edit Flow -->
                    <v-tooltip v-if="buttonId === 'edit' && canUpdate" text="Edit Flow Name and Description">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="edit-flow" class="mr-4" v-bind="props" @click="openEditFlowDialog" variant="tonal">
                                <v-icon>mdi-pencil-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Duplicate Flow -->
                    <v-tooltip v-if="buttonId === 'duplicate'" text="Duplicate Flow">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="duplicate-flow" class="mr-4" v-bind="props" @click="copyDataFlow" variant="tonal">
                                <v-icon>mdi-content-duplicate</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Import File -->
                    <v-tooltip v-if="buttonId === 'import' && canCreate" text="Import File">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="import-flow-btn" class="mr-4" v-bind="props" @click="openImportFileDialog" variant="tonal">
                                <v-icon>mdi-upload-outline</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Generate Output -->
                    <v-tooltip v-if="buttonId === 'generate' && canGenerateCode" text="Generate Output">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="generate-code" class="mr-4" v-bind="props" @click="openGenerateCodeDialog" variant="tonal">
                                <v-icon>mdi-xml</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Manage Data Model (Rules only) -->
                    <v-tooltip v-if="buttonId === 'dataModel' && projectType === 'rules' && canGenerateCode" text="Manage Data Model">
                        <template v-slot:activator="{ props }">
                            <v-btn class="mr-4" v-bind="props" @click="openManageDataModelDialog" variant="tonal">
                                <v-icon>mdi-table-cog</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Environment Variables (ETL only) -->
                    <v-tooltip v-if="buttonId === 'envVars' && projectType === 'etl'" text="Manage Environment Variables">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="env-vars-btn" class="mr-4" v-bind="props" @click="openManageEnvVarsDialog" variant="tonal">
                                <v-icon>mdi-variable</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- API Settings -->
                    <v-tooltip v-if="buttonId === 'apiSettings'" text="API Settings">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="api-settings-btn" class="mr-4" v-bind="props" @click="openManageApiSettingsDialog" variant="tonal">
                                <v-icon>mdi-api</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Settings -->
                    <v-tooltip v-if="buttonId === 'settings'" text="Manage Settings">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="settings-btn" class="mr-4" v-bind="props" @click="openManageSettingsDialog" variant="tonal">
                                <v-icon>mdi-cog</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>

                    <!-- Delete Flow -->
                    <v-tooltip v-if="buttonId === 'delete' && canDelete" text="Delete Flow">
                        <template v-slot:activator="{ props }">
                            <v-btn data-cy="delete-flow-btn" class="mr-4" v-bind="props" @click="openDeleteFlowDialog" variant="tonal">
                                <v-icon>mdi-trash-can</v-icon>
                            </v-btn>
                        </template>
                    </v-tooltip>
                </template>

                <!-- Overflow Menu (three dots) for hidden buttons -->
                <v-tooltip v-if="hiddenToolbarButtons.length > 0" text="Customize Toolbar" location="right">
                    <template v-slot:activator="{ props: tooltipProps }">
                        <v-menu location="bottom">
                            <template v-slot:activator="{ props: menuProps }">
                                <v-btn class="mr-4" v-bind="{ ...tooltipProps, ...menuProps }" variant="tonal">
                                    <v-icon>mdi-tune</v-icon>
                                </v-btn>
                            </template>
                            <v-list density="compact">
                        <template v-for="buttonId in hiddenToolbarButtons" :key="buttonId">
                            <!-- Run Flow -->
                            <v-list-item v-if="buttonId === 'run'" @click="runFlow()">
                                <template v-slot:prepend>
                                    <v-icon>mdi-play-circle-outline</v-icon>
                                </template>
                                <v-list-item-title>Run Flow</v-list-item-title>
                            </v-list-item>

                            <!-- Save Flow -->
                            <v-list-item v-if="buttonId === 'save' && canUpdate" @click="saveDataFlow(false)">
                                <template v-slot:prepend>
                                    <v-icon>mdi-content-save-outline</v-icon>
                                </template>
                                <v-list-item-title>Save Flow</v-list-item-title>
                            </v-list-item>

                            <!-- Edit Flow -->
                            <v-list-item v-if="buttonId === 'edit' && canUpdate" @click="openEditFlowDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-pencil-outline</v-icon>
                                </template>
                                <v-list-item-title>Edit Flow Name</v-list-item-title>
                            </v-list-item>

                            <!-- Duplicate Flow -->
                            <v-list-item v-if="buttonId === 'duplicate'" @click="copyDataFlow">
                                <template v-slot:prepend>
                                    <v-icon>mdi-content-duplicate</v-icon>
                                </template>
                                <v-list-item-title>Duplicate Flow</v-list-item-title>
                            </v-list-item>

                            <!-- Import File -->
                            <v-list-item v-if="buttonId === 'import' && canCreate" @click="openImportFileDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-upload-outline</v-icon>
                                </template>
                                <v-list-item-title>Import File</v-list-item-title>
                            </v-list-item>

                            <!-- Generate Output -->
                            <v-list-item v-if="buttonId === 'generate' && canGenerateCode" @click="openGenerateCodeDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-xml</v-icon>
                                </template>
                                <v-list-item-title>Generate Output</v-list-item-title>
                            </v-list-item>

                            <!-- Manage Data Model -->
                            <v-list-item v-if="buttonId === 'dataModel' && projectType === 'rules' && canGenerateCode" @click="openManageDataModelDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-table-cog</v-icon>
                                </template>
                                <v-list-item-title>Manage Data Model</v-list-item-title>
                            </v-list-item>

                            <!-- Environment Variables -->
                            <v-list-item v-if="buttonId === 'envVars' && projectType === 'etl'" @click="openManageEnvVarsDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-variable</v-icon>
                                </template>
                                <v-list-item-title>Environment Variables</v-list-item-title>
                            </v-list-item>

                            <!-- API Settings -->
                            <v-list-item v-if="buttonId === 'apiSettings'" @click="openManageApiSettingsDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-api</v-icon>
                                </template>
                                <v-list-item-title>API Settings</v-list-item-title>
                            </v-list-item>

                            <!-- Settings -->
                            <v-list-item v-if="buttonId === 'settings'" @click="openManageSettingsDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-cog</v-icon>
                                </template>
                                <v-list-item-title>Settings</v-list-item-title>
                            </v-list-item>

                            <!-- Delete Flow -->
                            <v-list-item v-if="buttonId === 'delete' && canDelete" @click="openDeleteFlowDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-trash-can</v-icon>
                                </template>
                                <v-list-item-title>Delete Flow</v-list-item-title>
                            </v-list-item>
                        </template>
                        
                        <v-divider></v-divider>
                        
                        <!-- Customize Toolbar Option -->
                        <v-list-item @click="openCustomizeToolbarDialog">
                            <template v-slot:prepend>
                                <v-icon>mdi-tune</v-icon>
                            </template>
                            <v-list-item-title>Customize Toolbar</v-list-item-title>
                        </v-list-item>
                    </v-list>
                        </v-menu>
                    </template>
                </v-tooltip>

                <!-- Customize Toolbar button if all buttons are visible -->
                <v-tooltip v-else text="Customize Toolbar">
                    <template v-slot:activator="{ props }">
                        <v-btn class="mr-4" v-bind="props" @click="openCustomizeToolbarDialog" variant="tonal">
                            <v-icon>mdi-tune</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>

                <!-- Dialogs -->
                <DialogImportFile ref="importFileDialog" />
                <DialogGenerateCode ref="generateCodeDialog" />
                <DialogManageDataModel ref="manageDataModelDialog" />
                <DialogManageEnvVars ref="manageEnvVarsDialog" />
                <DialogManageSettings ref="manageSettingsDialog" />
                <DialogManageApiSettings ref="manageApiSettingsDialog" />
                <DialogDeleteDataFlow ref="deleteFlowDialog" />
                <DialogCustomizeToolbar ref="customizeToolbarDialog" @preferences-updated="loadToolbarPreferences" />
            </v-col>

        </v-row>
    </v-card>
    <v-card class="pa-2 my-4 mb-0" :class="canvasCardClass" :variant="canvasCardVariant">
        <DataFlowCanvas />
    </v-card>
    <DataFlowResizeButton /> 
    <DataFlowExecutionResults />
    <DialogAddChangeLog ref="addChangeLog" @changeLogSaved="handleChangeLogSaved" />
    <DialogSaveDataFlowWarning ref="showWarningDialog" @updateDataFlowEvent="saveDataFlow(false)" />
    <DialogDuplicateDataFlow ref="dialogDuplicateDataFlow" />
    <DialogAddDataFlow ref="editFlowDialog" />
    <DialogDataFlowConflict 
        ref="conflictDialog" 
        @conflict-resolved="handleConflictResolved"
        @flow-saved-as-new="handleFlowSavedAsNew" 
    />

</div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import { useTheme } from 'vuetify';
import klcService from '@/klcService';
import { saveCurrentDataFlow, executeDataFlow, loadDataFlow } from '@/js/dataFlowFunctions';

import DataFlowCanvas from '@/components/VueFlowCore/DataFlowCanvas';
import DataFlowResizeButton from '@/components/VueFlowCore/DataFlowResizeButton';
import DataFlowExecutionResults from '@/components/VueFlowCore/DataFlowExecutionResults';
import DialogImportFile from '@/components/Dialogs/DialogImportFile';
import DialogAddChangeLog from '@/components/Dialogs/DialogAddChangeLog';
import DialogSaveDataFlowWarning from '@/components/Dialogs/DialogSaveDataFlowWarning';
import DialogGenerateCode from '@/components/Dialogs/DialogGenerateCode';
import DialogManageDataModel from '@/components/Dialogs/DialogManageDataModel';
import DialogManageEnvVars from '@/components/Dialogs/DialogManageEnvVars';
import DialogManageSettings from '@/components/Dialogs/DialogManageSettings';
import DialogDuplicateDataFlow from '@/components/Dialogs/DialogDuplicateDataFlow';
import DialogAddDataFlow from '@/components/Dialogs/DialogAddDataFlow';
import DialogDeleteDataFlow from '@/components/Dialogs/DialogDeleteDataFlow';
import DialogCustomizeToolbar from '@/components/Dialogs/DialogCustomizeToolbar';
import DialogManageApiSettings from '@/components/Dialogs/DialogManageApiSettings';
import DialogDataFlowConflict from '@/components/DialogDataFlowConflict';

// Import Vuex store
const store = useStore();
const theme = useTheme();

// Use alert state from Vuex store
const showValidationAlert = computed(() => store.state.showValidationAlert);
const showSuccessAlert = computed(() => store.state.showSuccessAlert);
const successAlertText = computed(() => store.state.successAlertText);
const validationAlertText = computed(() => store.state.validationAlertText);
const addChangeLog = ref(null);
const showWarningDialog = ref(null);
const dialogDuplicateDataFlow = ref(null);
const editFlowDialog = ref(null);
const deleteFlowDialog = ref(null);
const customizeToolbarDialog = ref(null);
const manageApiSettingsDialog = ref(null);
const conflictDialog = ref(null);

const projectType = computed(() => { return store.getters.getProjectDetails?.type?.toLowerCase() });
const envParameters = computed(() => { return store.state.envParameters });
const canDownload = computed(() => { return store.getters.getUserData.entitlements ? store.getters.getUserData.entitlements.downloadProject : true });
const canCreate = computed(() => { return store.getters.getUserData.entitlements ? store.getters.getUserData.entitlements.createProject : true });
const canGenerateCode = computed(() => { return store.getters.getUserData.entitlements ? store.getters.getUserData.entitlements.generateCode : true });
const canUpdate = computed(() => { return store.getters.getUserData.entitlements ? store.getters.getUserData.entitlements.updateProject : true });
const canDelete = computed(() => { return store.getters.getUserData.entitlements ? store.getters.getUserData.entitlements.deleteProject : true });

const lockedDf = computed(() => { return store.state.dataflowLockedBy && store.state.dataflowLockedBy !== '' ? true : false });
const hasUnsavedChanges = computed(() => { return store.state.hasUnsavedChanges });

// All available toolbar buttons - must match DialogCustomizeToolbar.vue
const allAvailableButtons = [
    'run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 
    'envVars', 'settings', 'apiSettings', 'delete'
];

// Toolbar preferences
const toolbarPreferences = computed(() => store.state.toolbarPreferences);

// Filter button order based on project type and permissions
const filteredButtonOrder = computed(() => {
    const allButtons = toolbarPreferences.value.buttonOrder || [];
    return allButtons.filter(buttonId => {
        // Filter out dataModel for non-Rules projects
        if (buttonId === 'dataModel' && projectType.value !== 'rules') {
            return false;
        }
        // Filter out envVars for non-ETL projects
        if (buttonId === 'envVars' && projectType.value !== 'etl') {
            return false;
        }
        return true;
    });
});

const visibleToolbarButtons = computed(() => {
    const visible = toolbarPreferences.value.visibleButtons || [];
    return filteredButtonOrder.value.filter(buttonId => visible.includes(buttonId));
});

const hiddenToolbarButtons = computed(() => {
    const visible = toolbarPreferences.value.visibleButtons || [];
    return filteredButtonOrder.value.filter(buttonId => !visible.includes(buttonId));
});

// Load toolbar preferences on mount
onMounted(async () => {
    await loadToolbarPreferences();
});

const loadToolbarPreferences = async () => {
    const username = store.getters.getUserData.username;
    if (username) {
        const res = await klcService.getToolbarPreferences(username);
        if (res.success) {
            const preferences = res.data;
            
            // Get buttons that should be available for current project type
            const availableButtons = allAvailableButtons.filter(buttonId => {
                if (buttonId === 'dataModel' && projectType.value !== 'rules') return false;
                if (buttonId === 'envVars' && projectType.value !== 'etl') return false;
                return true;
            });
            
            // Backwards compatibility: Add any new buttons that don't exist in saved preferences
            const newButtons = availableButtons.filter(id => !preferences.buttonOrder.includes(id));
            if (newButtons.length > 0) {
                preferences.buttonOrder = [...preferences.buttonOrder, ...newButtons];
                preferences.visibleButtons = [...preferences.visibleButtons, ...newButtons];
            }
            
            store.commit('setToolbarPreferences', preferences);
        }
    }
};

// Computed property for canvas card variant based on theme
const canvasCardVariant = computed(() => {
    return theme.global.name.value === 'dark' ? 'tonal' : 'flat';
});

// Computed property for canvas card class based on theme
const canvasCardClass = computed(() => {
    return theme.global.name.value === 'light' ? 'canvas-card--light' : '';
});

// Function to display success alerts
const displaySuccessAlert = (msg, displayTime = 2000) => {
    store.dispatch('displaySuccessAlert', { message: msg, duration: displayTime });
};

// Function to display issue alerts
const displayValidationAlert = (err, displayTime = 2000) => {
    store.dispatch('displayValidationAlert', { message: err, duration: displayTime });
};

// Helper to format runtimes
function msToMinAndSec(ms) {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    
    if (minutes && seconds) return `${minutes}m ${seconds}s`;
    if (minutes) return `${minutes}m`;
    if (seconds) return `${seconds}s`;
    return '0s';
}

// Run the flow and time the execution
async function runFlow() {
    // Clear notifications
    store.commit('setSuccessAlert', { text: '', show: false });
    store.commit('setValidationAlert', { text: '', show: false });

    // Execute
    const startTime = Date.now();
    try {
        await executeDataFlow();
        const execTime = Date.now() - startTime;
        
        // Check if any nodes failed during execution
        const executionResults = store.getters.getExecutionResults;
        const failedNodes = Object.entries(executionResults)
            .filter(([nodeId, result]) => result && !result.success)
            .map(([nodeId, result]) => ({ nodeId, alias: result.alias, error: result.error }));
        
        if (failedNodes.length > 0) {
            // Calculate approximate time when first failure occurred
            const totalNodes = Object.keys(executionResults).length;
            const failedNodeIndex = Object.keys(executionResults).findIndex(nodeId => 
                executionResults[nodeId] && !executionResults[nodeId].success
            );
            const approximateFailTime = Math.floor((execTime / totalNodes) * (failedNodeIndex + 1));
            
            const firstFailure = failedNodes[0];
            const nodeName = firstFailure.alias || firstFailure.nodeId;
            const errorMsg = firstFailure.error || 'Unknown error';
            
            displayValidationAlert(
                `Execution failed at ${nodeName} after ${msToMinAndSec(approximateFailTime)}`);
        } else {
            displaySuccessAlert(`Flow execution completed (${msToMinAndSec(execTime)})`);
        }
    } catch (error) {
        const execTime = Date.now() - startTime;
        console.error('Flow execution error:', error);
        displayValidationAlert(
            `Execution failed after ${msToMinAndSec(execTime)}`
        );
    }
}

// Function to check if Change Log Dialog should be opened on save
async function saveDataFlow(silenceAlert) {
    const showJiraTracking = store.state.showJiraTracking;

    if (showJiraTracking == "true") {
        addChangeLog.value.openChangeLogDialog(); 
    } else {
        performDataFlowSave();
    }
}

// Function triggered to save after change log is saved
async function handleChangeLogSaved() {
  performDataFlowSave();
}

async function performDataFlowSave(silenceAlert) {
    const { projectName, projectVersion, dataFlowName } = store.state;
    const res = await saveCurrentDataFlow();
    store.commit('setOverrideDf', false);

    if (res.success) {
        const dataflowres = await klcService.getDataFlow(projectName, projectVersion, dataFlowName);
        if (dataflowres.success) {        
            // No need to reload the canvas - the user already has the correct data displayed
            // Just update the metadata from the backend response
            
            store.commit('setDataFlowDescription', dataflowres.data.description);
            store.commit('setDataFlowEnvVars', dataflowres.data.data?.envVars || {});
            store.commit('setDataflowUpdatedAt', dataflowres.data.updatedAt);
            
            if (dataflowres.data._id) {
                store.state.dataFlowId = dataflowres.data._id;
            }
            if (dataflowres.data.lockedBy !== undefined) {
                store.commit('setDataflowLockedBy', dataflowres.data.lockedBy);
            }
            if (dataflowres.data.versionId) {
                store.state.dataFlowOriginalVersionId = dataflowres.data.versionId;
            }
            
            // Clear the unsaved changes flag and draft
            store.commit('setUnsavedChanges', false);
            store.commit('clearDraftDataFlow', { projectName, projectVersion, dataFlowName });
            displaySuccessAlert('Saved flow.', 3000);
        } else {
            displayValidationAlert('Backend error updating dataflow');
        }
    } else if (res.conflict && res.conflictInfo) {
        // Show conflict resolution dialog
        displayConflictDialog(res.conflictInfo, res.flowData);
    } else if (res.showWarningDialog) {
        displayWarningDialog();
    } else {
        displayValidationAlert('Backend error saving flow');
    }
}

// Function to discard unsaved changes and reload from backend
async function discardChanges() {
    const { projectName, projectVersion, dataFlowName } = store.state;
    
    try {
        // Clear the draft from store
        store.commit('clearDraftDataFlow', { projectName, projectVersion, dataFlowName });
        
        // Fetch fresh data from backend
        const res = await klcService.getDataFlow(projectName, projectVersion, dataFlowName);
        if (res.success) {
            // Reload the dataflow without the draft
            store.commit('setDataFlow', res.data);
            
            // Trigger canvas reset AFTER setDataFlow to prevent auto-save from the reload
            store.commit('triggerCanvasReset');
            
            displaySuccessAlert('Changes discarded.');
        } else {
            displayValidationAlert('Error reloading dataflow');
        }
    } catch (error) {
        console.error('Error discarding changes:', error);
        displayValidationAlert('Error discarding changes');
    }
}

// Function to display warning dialog
async function displayWarningDialog() {
    if (showWarningDialog.value && showWarningDialog.value.openWarningDialog) {
        showWarningDialog.value.openWarningDialog();
    }
}

// Function to display conflict resolution dialog
function displayConflictDialog(conflictInfo, flowData) {
    if (conflictDialog.value && conflictDialog.value.openConflictDialog) {
        conflictDialog.value.openConflictDialog(conflictInfo, flowData);
    }
}

// Handle conflict resolution events
function handleConflictResolved(result) {
    if (result.success) {
        displaySuccessAlert(result.message);
    } else {
        displayValidationAlert(result.error || 'Failed to resolve conflict');
    }
}

// Handle flow saved as new events
async function handleFlowSavedAsNew(result) {
    if (result.success) {
        // Automatically switch to the new flow
        const { projectName, projectVersion } = store.state;
        
        try {
            // Use the new flow data if provided, otherwise fetch it
            if (result.newFlowData) {
                // Switch to the new flow using the provided data
                store.commit('setDataFlow', result.newFlowData);
                store.commit('setUnsavedChanges', false);
                store.commit('clearDraftDataFlow', { projectName, projectVersion, dataFlowName: result.newFlowName });
                
                displaySuccessAlert(`Switched to new flow: "${result.newFlowName}"`);
            } else {
                // Fallback: fetch the new flow data
                const flowRes = await klcService.getDataFlow(projectName, projectVersion, result.newFlowName);
                if (flowRes.success) {
                    store.commit('setDataFlow', flowRes.data);
                    store.commit('setUnsavedChanges', false);
                    store.commit('clearDraftDataFlow', { projectName, projectVersion, dataFlowName: result.newFlowName });
                    
                    displaySuccessAlert(`Switched to new flow: "${result.newFlowName}"`);
                } else {
                    displaySuccessAlert(result.message);
                    displayValidationAlert('Could not automatically switch to new flow');
                }
            }
        } catch (error) {
            console.error('Error switching to new flow:', error);
            displaySuccessAlert(result.message);
            displayValidationAlert('Could not automatically switch to new flow');
        }
    } else {
        displayValidationAlert(result.error || 'Failed to save flow as new');
    }
}

// Create a reference to the dialog component
const importFileDialog = ref(null);

// Function to open the import file dialog
function openImportFileDialog() {
    const childComponent = importFileDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}

// Create a reference to the dialog component
const generateCodeDialog = ref(null);

// Function to open the code generation dialog
function openGenerateCodeDialog() {
    const childComponent = generateCodeDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}

// Create a reference to the dialog component
const manageDataModelDialog = ref(null);

// Function to open the data model management dialog
function openManageDataModelDialog() {
    const childComponent = manageDataModelDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}

// Create a reference to the dialog component
const manageEnvVarsDialog = ref(null);

// Function to open the data model management dialog
function openManageEnvVarsDialog() {
    const childComponent = manageEnvVarsDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}

// Create a reference to the dialog component
const manageSettingsDialog = ref(null);

// Function to open the data model management dialog
function openManageSettingsDialog() {
    const childComponent = manageSettingsDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}

// Duplicate Data Flow
async function copyDataFlow() {
    const childComponent = dialogDuplicateDataFlow.value;
    if (childComponent && childComponent.openDuplicateFlowDialog) {
        childComponent.openDuplicateFlowDialog();
    }
}

// Function to open the edit flow dialog
function openEditFlowDialog() {
    const { dataFlowName, dataFlowDescription, dataFlowId } = store.state;
    const childComponent = editFlowDialog.value;
    if (childComponent && childComponent.openAddFlowDialog) {
        childComponent.openAddFlowDialog(dataFlowId, dataFlowName, dataFlowDescription, true);
    }
}

async function lockDataflow(lock) {
    const { projectName, dataFlowName, dataflowLockedBy } = store.state;
    const { username, entitlements } = store.state.auth;
    console.log(projectName, dataFlowName, dataflowLockedBy);
    console.log(username, entitlements);
    const isAdmin = entitlements.isApplicationManager;
    if (!lock) {
        // We want to unlock the flow
        if (dataflowLockedBy !== username && !isAdmin) {
            // Prevent unlocking if current user is not the locker and is not an admin
            displayValidationAlert('You are not authorized to unlock this flow.');
            return;
        }
    }
    const res = await klcService.lockDataFlow(projectName, dataFlowName, username, lock);
    if(res.success) {
        const successMsg = res.data.lockedBy && res.data.lockedBy != '' ? 'Locked flow.' : 'Unlocked flow.';
        displaySuccessAlert(successMsg);
        store.commit('setDataflowLockedBy', res.data.lockedBy);
    } else {
        displayValidationAlert('Backend error locking flow.');
    }
}

// Function to close the data flow
function closeDataFlow() {
    store.commit('clearDataFlow', store.state.dataFlowName);
}

// Function to open delete flow dialog
function openDeleteFlowDialog() {
    const { dataFlowName, dataFlowDescription } = store.state;
    const childComponent = deleteFlowDialog.value;
    if (childComponent && childComponent.openDeleteFlowDialog) {
        childComponent.openDeleteFlowDialog({ name: dataFlowName, description: dataFlowDescription });
    }
}

// Function to open the API settings dialog
function openManageApiSettingsDialog() {
    const childComponent = manageApiSettingsDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}

// Function to open customize toolbar dialog
function openCustomizeToolbarDialog() {
    const childComponent = customizeToolbarDialog.value;
    if (childComponent && childComponent.openDialog) {
        childComponent.openDialog();
    }
}
</script>

<style lang="scss" scoped>
.canvas-card--light {
    border: 1px solid #aaa;
}
</style>