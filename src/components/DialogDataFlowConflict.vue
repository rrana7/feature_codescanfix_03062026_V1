<template>
    <v-dialog v-model="isDialogOpen" max-width="600" persistent>
        <v-card class="pa-6">
            <v-card-title class="text-h5 d-flex align-center pa-0 mb-4">
                <v-icon class="mr-2" color="warning">mdi-alert</v-icon>
                Data Flow Conflict Detected
            </v-card-title>

            <v-card-text class="pa-0">
                <v-alert type="warning" variant="tonal" class="mb-4">
                    {{ conflictInfo?.message || 'Another user has modified this data flow since you opened it.' }}
                </v-alert>

                <div class="mb-4">
                    <strong>Last modified by:</strong> {{ conflictInfo?.lastModifiedBy || 'Unknown' }} 
                    <br>
                    <strong>Last modified:</strong> {{ conflictInfo?.lastModifiedAt }}
                </div>

                <v-divider class="my-4"></v-divider>

                <p class="text-body-2 mb-4">
                    Choose how you would like to handle this conflict:
                </p>

                <v-radio-group v-model="selectedOption" column>
                    <v-radio
                        label="Save as new data flow"
                        value="saveAsNew"
                        class="mb-2"
                    ></v-radio>

                    <v-radio
                        label="Discard your changes"
                        value="discardChanges"
                        class="mb-2"
                    ></v-radio>
                </v-radio-group>

                <!-- New name input for save-as-new option -->
                <v-text-field
                    v-if="selectedOption === 'saveAsNew'"
                    v-model="newFlowName"
                    label="New flow name"
                    :placeholder="conflictInfo?.conflictOptions?.saveAsNew?.suggestedName"
                    variant="outlined"
                    density="compact"
                    class="mt-4"
                    :error="!!nameError"
                    :error-messages="nameError"
                    @input="validateNewName"
                ></v-text-field>
            </v-card-text>

            <v-card-actions class="pa-0 pt-6">
                <v-spacer></v-spacer>
                <v-btn @click="closeDialog" variant="text">
                    Cancel
                </v-btn>
                <v-btn
                    @click="handleConflict"
                    variant="text"
                    :disabled="!canProceed"
                    :loading="loading"
                >
                    {{ getActionButtonText() }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useStore } from 'vuex';
import klcService from '@/klcService';
import { saveCurrentDataFlow } from '@/js/dataFlowFunctions';

const store = useStore();
const emit = defineEmits(['conflict-resolved', 'flow-saved-as-new']);

// Dialog state
const isDialogOpen = ref(false);
const conflictInfo = ref(null);
const flowData = ref(null);
const selectedOption = ref('saveAsNew');
const newFlowName = ref('');
const nameError = ref('');
const loading = ref(false);

// Computed properties
const canProceed = computed(() => {
    if (selectedOption.value === 'saveAsNew') {
        return newFlowName.value.trim() && !nameError.value;
    }
    return true;
});

// Watch for changes in selected option to reset name error
watch(selectedOption, () => {
    nameError.value = '';
});

// Validate new flow name
function validateNewName() {
    const name = newFlowName.value.trim();
    if (!name) {
        nameError.value = 'Flow name is required';
        return;
    }
    
    // Check for duplicate names
    const existingFlows = store.state.dataFlowsList || [];
    if (existingFlows.some(flow => flow.name.toLowerCase() === name.toLowerCase())) {
        nameError.value = 'A flow with this name already exists';
        return;
    }
    
    nameError.value = '';
}

// Get action button text based on selected option
function getActionButtonText() {
    switch (selectedOption.value) {
        case 'saveAsNew':
            return 'Save as New';
        case 'discardChanges':
            return 'Discard Changes';
        default:
            return 'Proceed';
    }
}

// Open dialog with conflict information
function openConflictDialog(conflictData, dataFlow) {
    conflictInfo.value = conflictData;
    flowData.value = dataFlow;
    selectedOption.value = 'saveAsNew';
    newFlowName.value = conflictData?.conflictOptions?.saveAsNew?.suggestedName || '';
    nameError.value = '';
    isDialogOpen.value = true;
}

// Close dialog
function closeDialog() {
    isDialogOpen.value = false;
    conflictInfo.value = null;
    flowData.value = null;
    selectedOption.value = 'saveAsNew';
    newFlowName.value = '';
    nameError.value = '';
    loading.value = false;
}

// Handle conflict resolution
async function handleConflict() {
    if (!canProceed.value) return;

    loading.value = true;
    const { projectName, projectVersion } = store.state;

    try {
        switch (selectedOption.value) {
            case 'saveAsNew':
                await handleSaveAsNew();
                break;
            case 'discardChanges':
                await handleDiscardChanges();
                break;
        }
    } catch (error) {
        console.error('Error handling conflict resolution:', error);
        emit('conflict-resolved', { success: false, error: error.message });
    } finally {
        loading.value = false;
    }
}

// Handle save as new
async function handleSaveAsNew() {
    const { projectName, projectVersion } = store.state;
    const name = newFlowName.value.trim();

    try {
        // First create a new data flow
        const createRes = await klcService.createDataFlow(projectName, projectVersion, name, flowData.value.description || `Copy of ${flowData.value.name}`);
        
        if (!createRes.success) {
            if (createRes.error && createRes.error.includes('already exists')) {
                nameError.value = 'A flow with this name already exists';
                return;
            }
            throw new Error(createRes.error || 'Failed to create new flow');
        }

        // Then update the new flow with our current data
        const updateFlowData = {
            name: name,
            description: flowData.value.description || `Copy of ${flowData.value.name}`,
            data: flowData.value.data
        };
        
        const saveRes = await klcService.saveDataFlow(projectName, projectVersion, updateFlowData);
        
        if (!saveRes.success) {
            throw new Error(saveRes.error || 'Failed to update new flow with data');
        }
        
        // Refresh data flow list
        const listRes = await klcService.getDataFlowList(projectName, projectVersion);
        if (listRes.success) {
            store.commit('setDataFlowsList', listRes.data);
        }
        
        // Get the newly created flow data for immediate switching
        const newFlowRes = await klcService.getDataFlow(projectName, projectVersion, name);
        
        closeDialog();
        emit('flow-saved-as-new', { 
            success: true, 
            newFlowName: name,
            newFlowData: newFlowRes.success ? newFlowRes.data : null,
            message: `Flow saved as "${name}" successfully.` 
        });
        
    } catch (error) {
        console.error('Error in save as new:', error);
        throw error;
    }
}

// Handle discard changes
async function handleDiscardChanges() {
    const { projectName, projectVersion, dataFlowName } = store.state;
    
    // Reload the flow from the database
    const res = await klcService.getDataFlow(projectName, projectVersion, dataFlowName);
    if (res.success) {
        store.commit('setDataFlow', res.data);
        store.commit('setUnsavedChanges', false);
        store.commit('clearDraftDataFlow', { projectName, projectVersion, dataFlowName });
        
        closeDialog();
        emit('conflict-resolved', { 
            success: true, 
            action: 'discarded',
            message: 'Changes discarded. Flow reloaded from server.' 
        });
    } else {
        throw new Error('Failed to reload flow from server');
    }
}

// Expose methods for parent component
defineExpose({
    openConflictDialog
});
</script>

<style scoped>
/* Minimal styling - let Vuetify handle colors */
</style>