<template>
    <v-dialog v-model="dialog" max-width="600px" max-height="85vh" persistent scrollable>
        <v-card>
            <v-card-title class="text-h5 py-3">
                Customize Toolbar
                <v-btn icon size="small" variant="text" class="float-right" @click="closeDialog">
                    <v-icon>mdi-close</v-icon>
                </v-btn>
            </v-card-title>
            
            <v-divider></v-divider>
            
            <v-card-text class="pt-3 pb-1">
                <p class="mb-2 text-body-2">Drag to reorder. Use the eye icon to show/hide buttons.</p>
                
                <v-card variant="outlined" class="mb-3">
                    <v-card-title class="text-subtitle-2 py-2 bg-grey-lighten-4">
                        Visible Buttons
                        <v-chip size="x-small" class="ml-2">{{ visibleButtonsList.length }}</v-chip>
                    </v-card-title>
                    <v-card-text class="py-2">
                        <draggable
                            v-model="visibleButtonsList"
                            :component-data="{name: 'fade'}"
                            item-key="id"
                            handle=".drag-handle"
                            @end="onDragEnd"
                            class="draggable-list"
                        >
                            <template #item="{element}">
                                <v-card
                                    variant="outlined"
                                    class="mb-1 pa-2 d-flex align-center toolbar-item"
                                    :class="{'disabled-button': !isButtonAllowed(element.id)}"
                                >
                                    <v-icon class="drag-handle mr-3" style="cursor: grab;">mdi-drag</v-icon>
                                    <v-icon class="mr-3">{{ element.icon }}</v-icon>
                                    <span class="flex-grow-1">{{ element.label }}</span>
                                    <v-tooltip text="Hide from toolbar" v-if="isButtonAllowed(element.id)">
                                        <template v-slot:activator="{ props }">
                                            <v-btn
                                                v-bind="props"
                                                icon
                                                size="small"
                                                variant="text"
                                                @click="toggleVisibility(element.id)"
                                            >
                                                <v-icon>mdi-eye-off-outline</v-icon>
                                            </v-btn>
                                        </template>
                                    </v-tooltip>
                                    <v-chip v-else size="x-small" class="ml-2" color="grey">Restricted</v-chip>
                                </v-card>
                            </template>
                        </draggable>
                        <v-alert v-if="visibleButtonsList.length === 0" type="info" variant="tonal" density="compact">
                            No visible buttons. Add buttons from the hidden list below.
                        </v-alert>
                    </v-card-text>
                </v-card>

                <v-card variant="outlined">
                    <v-card-title class="text-subtitle-2 py-2 bg-grey-lighten-4">
                        Hidden Buttons (Overflow Menu)
                        <v-chip size="x-small" class="ml-2">{{ hiddenButtonsList.length }}</v-chip>
                    </v-card-title>
                    <v-card-text class="py-2">
                        <div v-for="button in hiddenButtonsList" :key="button.id" class="mb-1">
                            <v-card variant="outlined" class="pa-2 d-flex align-center toolbar-item">
                                <v-icon class="mr-3">{{ button.icon }}</v-icon>
                                <span class="flex-grow-1">{{ button.label }}</span>
                                <v-tooltip text="Show in toolbar">
                                    <template v-slot:activator="{ props }">
                                        <v-btn
                                            v-bind="props"
                                            icon
                                            size="small"
                                            variant="text"
                                            @click="toggleVisibility(button.id)"
                                        >
                                            <v-icon>mdi-eye-outline</v-icon>
                                        </v-btn>
                                    </template>
                                </v-tooltip>
                            </v-card>
                        </div>
                        <v-alert v-if="hiddenButtonsList.length === 0" type="info" variant="tonal" density="compact" icon="false">
                            All available buttons are visible in the toolbar.
                        </v-alert>
                    </v-card-text>
                </v-card>
            </v-card-text>

            <v-divider></v-divider>

            <v-card-actions class="px-4 py-3">
                <v-btn variant="text" @click="resetToDefaults">
                    Reset to Defaults
                </v-btn>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDialog">
                    Cancel
                </v-btn>
                <v-btn color="primary" variant="flat" @click="savePreferences">
                    Save
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useStore } from 'vuex';
import draggable from 'vuedraggable';
import klcService from '@/klcService';

const store = useStore();
const dialog = ref(false);

// All available toolbar buttons with metadata
const allButtons = [
    { id: 'run', label: 'Run Flow', icon: 'mdi-play-circle-outline', requiresPermission: null },
    { id: 'save', label: 'Save Flow', icon: 'mdi-content-save-outline', requiresPermission: 'updateProject' },
    { id: 'edit', label: 'Edit Flow Name', icon: 'mdi-pencil-outline', requiresPermission: 'updateProject' },
    { id: 'duplicate', label: 'Duplicate Flow', icon: 'mdi-content-duplicate', requiresPermission: null },
    { id: 'import', label: 'Import File', icon: 'mdi-upload-outline', requiresPermission: 'createProject' },
    { id: 'generate', label: 'Generate Output', icon: 'mdi-xml', requiresPermission: 'generateCode' },
    { id: 'dataModel', label: 'Manage Data Model', icon: 'mdi-table-cog', requiresPermission: 'generateCode' },
    { id: 'envVars', label: 'Environment Variables', icon: 'mdi-variable', requiresPermission: null },
    { id: 'settings', label: 'Settings', icon: 'mdi-cog', requiresPermission: null },
    { id: 'apiSettings', label: 'API Settings', icon: 'mdi-api', requiresPermission: null },
    { id: 'delete', label: 'Delete Flow', icon: 'mdi-trash-can', requiresPermission: 'deleteProject' }
];

const visibleButtons = ref([]);
const buttonOrder = ref([]);

// Computed lists based on visibility
const visibleButtonsList = computed({
    get() {
        return buttonOrder.value
            .filter(id => visibleButtons.value.includes(id))
            .map(id => allButtons.find(b => b.id === id))
            .filter(Boolean);
    },
    set(newList) {
        buttonOrder.value = [
            ...newList.map(b => b.id),
            ...buttonOrder.value.filter(id => !visibleButtons.value.includes(id))
        ];
    }
});

const hiddenButtonsList = computed(() => {
    return buttonOrder.value
        .filter(id => !visibleButtons.value.includes(id))
        .map(id => allButtons.find(b => b.id === id))
        .filter(Boolean);
});

// Check if button is allowed based on user permissions
const isButtonAllowed = (buttonId) => {
    const button = allButtons.find(b => b.id === buttonId);
    if (!button || !button.requiresPermission) return true;
    
    const entitlements = store.getters.getUserData.entitlements;
    return entitlements ? entitlements[button.requiresPermission] : true;
};

const projectType = computed(() => store.getters.getProjectDetails?.type?.toLowerCase());

// Filter buttons based on project type
const getFilteredButtons = () => {
    return allButtons.filter(button => {
        // Hide data model button for non-Business Rules projects
        if (button.id === 'dataModel' && projectType.value !== 'rules') {
            return false;
        }
        // Hide env vars button for non-ETL projects
        if (button.id === 'envVars' && projectType.value !== 'etl') {
            return false;
        }
        return true;
    });
};

const openDialog = async () => {
    dialog.value = true;
    await loadPreferences();
};

const closeDialog = () => {
    dialog.value = false;
};

const loadPreferences = async () => {
    const username = store.getters.getUserData.username;
    const res = await klcService.getToolbarPreferences(username);
    
    if (res.success) {
        const filtered = getFilteredButtons();
        const filteredIds = filtered.map(b => b.id);
        
        // Filter out buttons that don't exist in current project type
        visibleButtons.value = res.data.visibleButtons.filter(id => filteredIds.includes(id));
        buttonOrder.value = res.data.buttonOrder.filter(id => filteredIds.includes(id));
        
        // Add any new buttons that weren't in saved preferences
        const newButtons = filteredIds.filter(id => !buttonOrder.value.includes(id));
        buttonOrder.value = [...buttonOrder.value, ...newButtons];
        visibleButtons.value = [...visibleButtons.value, ...newButtons];
    } else {
        resetToDefaults();
    }
};

const toggleVisibility = (buttonId) => {
    if (visibleButtons.value.includes(buttonId)) {
        visibleButtons.value = visibleButtons.value.filter(id => id !== buttonId);
    } else {
        visibleButtons.value.push(buttonId);
    }
};

const onDragEnd = () => {
    // The buttonOrder is automatically updated by the v-model binding
};

const resetToDefaults = () => {
    const filtered = getFilteredButtons();
    buttonOrder.value = filtered.map(b => b.id);
    visibleButtons.value = [...buttonOrder.value];
};

const savePreferences = async () => {
    const username = store.getters.getUserData.username;
    const preferences = {
        visibleButtons: visibleButtons.value,
        buttonOrder: buttonOrder.value
    };
    
    const res = await klcService.updateToolbarPreferences(username, preferences);
    
    if (res.success) {
        // Update Vuex store to trigger toolbar refresh
        store.commit('setToolbarPreferences', preferences);
        closeDialog();
    } else {
        alert('Failed to save toolbar preferences');
    }
};

defineExpose({
    openDialog
});
</script>

<style lang="scss" scoped>
.toolbar-item {
    transition: all 0.2s ease;
    
    &:hover {
        background-color: rgba(0, 0, 0, 0.02);
    }
}

.disabled-button {
    opacity: 0.6;
    background-color: rgba(0, 0, 0, 0.02);
}

.drag-handle:active {
    cursor: grabbing;
}

.draggable-list {
    min-height: 50px;
}

.fade-move {
    transition: transform 0.3s ease;
}
</style>
