<template>
<v-list>  
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Deleted Persona Warning -->
    <v-list-item v-if="personaDeleted" class="pa-2 mb-2">
        <v-alert type="warning" density="compact" variant="tonal" class="text-body-2">
            <div class="font-weight-medium">Persona no longer exists</div>
            <div class="text-caption">The selected persona has been deleted. Please select a new persona to execute this node.</div>
        </v-alert>
    </v-list-item>

    <!-- Updated Persona Warning -->
    <v-list-item v-if="personaUpdated" class="pa-2 mb-2">
        <v-alert type="info" density="compact" variant="tonal" class="text-body-2">
            <div class="font-weight-medium">Persona has been updated</div>
            <div class="text-caption mb-2">The selected persona has been modified since the last execution. Cached results may be outdated.</div>
            <div v-if="personaChanges.length > 0" class="mt-2">
                <div class="d-flex flex-wrap ga-2">
                    <v-chip
                        v-for="(change, index) in personaChanges"
                        :key="index"
                        size="small"
                        :color="getChangeChipColor(change.type)"
                        variant="tonal"
                        class="persona-change-chip"
                    >
                        <v-icon v-if="change.type !== 'prompt'" size="16" class="mr-1">{{ getChangeIcon(change.type) }}</v-icon>
                        {{ change.label }}
                    </v-chip>
                </div>
            </div>
            <v-btn
                variant="flat"
                color="primary"
                size="small"
                class="mt-2"
                @click="clearCachedDataAndDismissWarning"
            >
                <v-icon class="mr-1" size="small">mdi-refresh</v-icon>
                Clear Cache
            </v-btn>
        </v-alert>
    </v-list-item>

    <!-- Persona Selection -->
    <v-list-item class="pa-2 mb-2">
        <div class="d-flex align-center justify-space-between mb-2">
            <v-list-item-title>Persona <span class="text-red">*</span></v-list-item-title>
            <v-btn icon size="x-small" variant="text" @click="loadPersonas" title="Refresh personas">
                <v-icon size="small">mdi-refresh</v-icon>
            </v-btn>
        </div>
        <v-select 
            label="" 
            v-model="nodeProps.personaId" 
            :items="personaItems" 
            item-title="text" 
            item-value="value" 
            variant="outlined" 
            hide-details 
            density="comfortable"
            @update:modelValue="handlePersonaChange"
        ></v-select>
    </v-list-item>

    <!-- Persona Details (Read-only) -->
    <v-list-item class="pa-2 mb-2" v-if="selectedPersona">
        <v-list-item-title class="mb-2">Persona Details</v-list-item-title>
        <v-card class="pa-3 persona-details-card" variant="outlined">
            <div class="d-flex align-center flex-wrap ga-2">
                <v-chip size="small" :color="isTabularOutput ? 'green' : 'blue'" variant="tonal">
                    {{ isTabularOutput ? 'Tabular' : 'Document' }}
                </v-chip>
                <v-chip v-if="selectedPersona.llmModel" size="small" color="purple" variant="tonal">
                    <v-icon size="16" class="mr-1">mdi-brain</v-icon>
                    {{ getModelDisplayName(selectedPersona.llmModel) }}
                </v-chip>
                <!-- <span v-if="selectedPersona.downloadFormat" class="text-caption">{{ selectedPersona.downloadFormat.toUpperCase() }}</span>
                <span v-else class="text-caption text-grey">{{ isTabularOutput ? 'CSV (default)' : 'PDF (default)' }}</span> -->
                <v-spacer></v-spacer>
                <span class="text-caption tool-count-badge">{{ toolGroupsCount }} tool{{ toolGroupsCount === 1 ? '' : 's' }}</span>
            </div>
            <div v-if="selectedPersona.description" class="text-caption text-grey mt-2">{{ selectedPersona.description }}</div>
        </v-card>
    </v-list-item>

    <!-- User Prompt (Editable) -->
    <v-list-item class="pa-2 mb-2" v-if="selectedPersona">
        <div class="d-flex align-center mb-2">
            <v-list-item-title>Agent Prompt</v-list-item-title>
            <v-chip v-if="promptModified" color="primary" size="small" class="ml-2" variant="flat" border style="font-family: Roboto, sans-serif;">
                <v-icon size="16" class="mr-2">mdi-content-save-alert-outline</v-icon>
                Unsaved Changes
            </v-chip>
            <div v-else-if="saveStatusMessage" :class="`text-caption ml-2 ${saveStatusMessage.includes('Error') ? 'text-error' : 'text-success'}`">
                <v-icon size="small" class="mr-1">{{ saveStatusMessage.includes('Error') ? 'mdi-alert-circle' : 'mdi-check' }}</v-icon>
                {{ saveStatusMessage }}
            </div>
        </div>
        <div style="position: relative;">
            <v-textarea 
                label="" 
                v-model="editablePrompt" 
                variant="outlined" 
                hide-details 
                density="comfortable"
                rows="6"
                no-resize
                :disabled="isSavingPersona"
                @input="handlePromptInput"
            ></v-textarea>
            <v-btn icon @click="openPromptDialog" class="btn-expand-textarea" variant="text">
                <v-icon>mdi-arrow-expand-all</v-icon>
            </v-btn>
        </div>
        
        <!-- Save Button -->
        <v-btn
            v-if="promptModified"
            variant="flat"
            color="primary"
            size="small"
            class="mt-2"
            :loading="isSavingPersona"
            :disabled="isSavingPersona || !editablePrompt.trim()"
            @click="createVersionedPersona"
        >
            <v-icon class="mr-1" size="small">mdi-content-save</v-icon>
            Save as New Version
        </v-btn>
    </v-list-item>
</v-list>

<!-- Expanded Prompt Dialog (Editable) -->
<v-dialog v-model="promptDialog" max-width="900px" persistent>
    <v-card>
        <v-card-title class="d-flex justify-space-between align-center">
            <div class="d-flex align-center">
                <span>Agent Prompt</span>
                <v-chip v-if="promptModified" color="primary" size="small" class="ml-2" variant="flat" border style="font-family: Roboto, sans-serif;">
                    <v-icon size="16" class="mr-2">mdi-content-save-alert-outline</v-icon>
                    Unsaved Changes
                </v-chip>
                <div v-else-if="saveStatusMessage" :class="`text-caption ml-2 ${saveStatusMessage.includes('Error') ? 'text-error' : 'text-success'}`">
                    <v-icon size="small" class="mr-1">{{ saveStatusMessage.includes('Error') ? 'mdi-alert-circle' : 'mdi-check' }}</v-icon>
                    {{ saveStatusMessage }}
                </div>
            </div>
            <v-btn icon="mdi-close" variant="text" @click="closePromptDialog"></v-btn>
        </v-card-title>
        <v-card-text>
            <v-textarea
                v-model="editablePrompt"
                variant="outlined"
                rows="20"
                auto-grow
                :disabled="isSavingPersona"
                @input="handlePromptInput"
                placeholder="No persona selected"
            ></v-textarea>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closePromptDialog" :disabled="isSavingPersona">Close</v-btn>
            <v-btn
                v-if="promptModified"
                variant="flat"
                color="primary"
                :loading="isSavingPersona"
                :disabled="isSavingPersona || !editablePrompt.trim()"
                @click="createVersionedPersona"
            >
                <v-icon class="mr-1" size="small">mdi-content-save</v-icon>
                Save as New Version
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';

import klcService from '@/klcService';
import { updateNodeData } from '@/js/dataFlowFunctions';

export default {
    name: 'DataFlowAgentProperties',
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            personas: [],
            toolGroups: [],
            promptDialog: false,
            personaDeleted: false,
            personaUpdated: false,
            personaChanges: [],
            // Editable prompt state
            editablePrompt: '',
            originalPrompt: '',
            promptModified: false,
            isSavingPersona: false,
            saveStatusMessage: '',
            saveStatusTimeout: null
        }
    },
    computed: {
        selectedNode() {
            return this.$store.state.selectedNode;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        projectName() {
            return this.$store.state.projectName;
        },
        projectVersion() {
            return this.$store.state.projectVersion;
        },
        personaItems() {
            return this.personas.map(p => ({
                text: p.personaName,
                value: p.personaId
            }));
        },
        selectedPersona() {
            if (!this.nodeProps.personaId) return null;
            return this.personas.find(p => p.personaId === this.nodeProps.personaId) || null;
        },
        isTabularOutput() {
            return this.selectedPersona?.outputMode === 'tabular';
        },
        toolGroupsCount() {
            if (!this.selectedPersona || !this.selectedPersona.selectedTools) return 0;
            const toolNames = new Set(this.selectedPersona.selectedTools.map(t => t.toolName));
            const groups = this.toolGroups.filter(group => group.tools.some(t => toolNames.has(t)));
            return groups.length;
        }
    },
    watch: {
        projectName() {
            this.loadPersonas();
            this.loadToolGroups();
        },
        projectVersion() {
            this.loadPersonas();
            this.loadToolGroups();
        },
        selectedPersona: {
            handler(newVal) {
                this.syncEditablePrompt();
            },
            immediate: true
        }
    },
    async mounted() {
        this.initializeData();
    },
    beforeUnmount() {
        // Clear timeout to prevent memory leaks
        if (this.saveStatusTimeout) {
            clearTimeout(this.saveStatusTimeout);
        }
    },
    methods: {
        initializeData() {
            setTimeout(() => {
                this.loadPersonas();
                this.loadToolGroups();
            }, 100);
        },
        async loadPersonas() {
            if (!this.projectName || !this.projectVersion) {
                this.personas = [];
                return;
            }
            
            try {
                const response = await klcService.getPersonas(this.projectName, this.projectVersion);
                if (response.success && response.data) {
                    this.personas = Array.isArray(response.data) ? response.data : [];
                } else {
                    this.personas = [];
                }

                // Detect stale persona reference
                const currentPersona = this.personas.find(p => p.personaId === this.nodeProps.personaId);
                
                if (this.nodeProps.personaId && !currentPersona) {
                    // Persona was deleted
                    this.personaDeleted = true;
                    this.personaUpdated = false;
                    this.nodeProps.personaId = null;
                    this.nodeProps.personaName = null;
                    this.nodeProps.outputMode = null;
                    this.nodeProps.downloadFormat = null;
                    this.nodeProps.personaUpdatedFlag = false;
                } else if (this.nodeProps.personaId && currentPersona) {
                    // Persona exists - sync latest outputMode/downloadFormat from persona
                    this.personaDeleted = false;
                    this.nodeProps.outputMode = currentPersona.outputMode;
                    this.nodeProps.downloadFormat = currentPersona.downloadFormat;
                    
                    // Check if persona has been updated since cache was created
                    if (this.nodeProps.cachedPDF && 
                        this.nodeProps.cachedPDF.cachedAt && 
                        currentPersona.updatedAt) {
                        const personaUpdated = new Date(currentPersona.updatedAt);
                        const cacheCreated = new Date(this.nodeProps.cachedPDF.cachedAt);
                        
                        if (personaUpdated > cacheCreated) {
                            // Persona was modified after cache was created - detect what changed
                            this.personaUpdated = true;
                            this.personaChanges = this.detectPersonaChanges(currentPersona);
                            this.nodeProps.personaUpdatedFlag = true;
                        } else {
                            this.personaUpdated = false;
                            this.personaChanges = [];
                            this.nodeProps.personaUpdatedFlag = false;
                        }
                    } else {
                        this.personaUpdated = false;
                        this.personaChanges = [];
                        this.nodeProps.personaUpdatedFlag = false;
                    }
                }
            } catch (error) {
                console.error('[Agent Properties] Error loading personas:', error);
                this.personas = [];
            }
        },
        async loadToolGroups() {
            if (!this.projectName || !this.projectVersion) {
                this.toolGroups = [];
                return;
            }
            try {
                const response = await klcService.getToolGroups(this.projectName, this.projectVersion);
                if (response.success && response.data) {
                    this.toolGroups = Array.isArray(response.data) ? response.data : [];
                } else {
                    this.toolGroups = [];
                }
            } catch (err) {
                console.error('[Agent Properties] Error loading tool groups:', err);
                this.toolGroups = [];
            }
        },
        handlePersonaChange(personaId) {
            this.personaDeleted = false;
            this.personaUpdated = false;
            this.nodeProps.personaUpdatedFlag = false;
            const persona = this.personas.find(p => p.personaId === personaId);
            if (persona) {
                this.nodeProps.personaName = persona.personaName;
                this.nodeProps.outputMode = persona.outputMode;
                this.nodeProps.downloadFormat = persona.downloadFormat;
                
                // Clear cached data when persona changes
                this.clearCachedData();
            } else {
                this.nodeProps.personaName = null;
                this.nodeProps.outputMode = null;
                this.nodeProps.downloadFormat = null;
            }
        },
        clearCachedData() {
            // Clear any cached output for this node since persona configuration changed
            if (this.nodeProps.cachedPDF) {
                delete this.nodeProps.cachedPDF;
                this.nodeProps.personaUpdatedFlag = false;
                console.log('[Agent Properties] Cleared cached data due to persona change');
            }
        },
        clearCachedDataAndDismissWarning() {
            this.clearCachedData();
            this.personaUpdated = false;
            this.personaChanges = [];
            this.$store.commit('setUnsavedChanges', true);
        },
        detectPersonaChanges(currentPersona) {
            const changes = [];
            const cachedPersonaSnapshot = this.nodeProps.cachedPDF?.personaSnapshot;
            
            if (!cachedPersonaSnapshot) {
                return [{ type: 'general', label: 'Persona configuration has changed' }];
            }
            
            // Compare prompt
            if (cachedPersonaSnapshot.userPrompt !== currentPersona.userPrompt) {
                changes.push({ type: 'prompt', label: 'Prompt modified' });
            }
            
            // Compare output mode
            if (cachedPersonaSnapshot.outputMode !== currentPersona.outputMode) {
                const label = `${cachedPersonaSnapshot.outputMode} → ${currentPersona.outputMode}`;
                changes.push({ type: 'outputMode', label: label });
            }
            
            // Compare download format
            if (cachedPersonaSnapshot.downloadFormat !== currentPersona.downloadFormat) {
                const oldFormat = (cachedPersonaSnapshot.downloadFormat || 'csv').toUpperCase();
                const newFormat = (currentPersona.downloadFormat || 'csv').toUpperCase();
                changes.push({ type: 'format', label: `${oldFormat} → ${newFormat}` });
            }
            
            // Compare model
            if (cachedPersonaSnapshot.llmModel !== currentPersona.llmModel) {
                const oldModel = cachedPersonaSnapshot.llmModel || 'default';
                const newModel = currentPersona.llmModel || 'default';
                const label = `${this.getModelDisplayName(oldModel)} → ${this.getModelDisplayName(newModel)}`;
                changes.push({ type: 'model', label: label });
            }
            
            // Compare tools
            const oldTools = new Set((cachedPersonaSnapshot.selectedTools || []).map(t => t.toolName));
            const newTools = new Set((currentPersona.selectedTools || []).map(t => t.toolName));

            const addedTools = [...newTools].filter(t => !oldTools.has(t));
            const removedTools = [...oldTools].filter(t => !newTools.has(t));

            if (addedTools.length > 0) {
                changes.push({ type: 'toolsAdded', label: `+${addedTools.length} tool${addedTools.length > 1 ? 's' : ''}` });
            }
            if (removedTools.length > 0) {
                changes.push({ type: 'toolsRemoved', label: `-${removedTools.length} tool${removedTools.length > 1 ? 's' : ''}` });
            }

            // Compare output fields (structured schema for tabular personas)
            const oldFields = JSON.stringify((cachedPersonaSnapshot.outputFields || []).map(f => ({ name: f.fieldName, type: f.fieldType })));
            const newFields = JSON.stringify((currentPersona.outputFields || []).map(f => ({ name: f.fieldName, type: f.fieldType })));

            if (oldFields !== newFields) {
                changes.push({ type: 'schema', label: 'Output schema modified' });
            }

            return changes.length > 0 ? changes : [{ type: 'general', label: 'Persona configuration has changed' }];
        },
        openPromptDialog() {
            this.promptDialog = true;
        },
        closePromptDialog() {
            this.promptDialog = false;
        },
        handlePromptInput() {
            this.promptModified = this.editablePrompt !== this.originalPrompt;
        },
        syncEditablePrompt() {
            if (this.selectedPersona) {
                this.editablePrompt = this.selectedPersona.userPrompt;
                this.originalPrompt = this.selectedPersona.userPrompt;
                this.promptModified = false;
                this.saveStatusMessage = '';
            } else {
                this.editablePrompt = '';
                this.originalPrompt = '';
                this.promptModified = false;
                this.saveStatusMessage = '';
            }
        },
        getNextVersionName(baseName) {
            // Parse version from persona name (e.g., "Data Analyst v2" -> base="Data Analyst", version=2)
            const versionRegex = /^(.+?)\s+v(\d+)$/;
            const match = baseName.match(versionRegex);
            
            let baseNameWithoutVersion = match ? match[1] : baseName;
            
            // Find all personas with matching base name
            const matchingPersonas = this.personas.filter(p => {
                const pMatch = p.personaName.match(versionRegex);
                const pBase = pMatch ? pMatch[1] : p.personaName;
                return pBase === baseNameWithoutVersion;
            });
            
            // Find highest version number
            let maxVersion = 0;
            matchingPersonas.forEach(p => {
                const pMatch = p.personaName.match(versionRegex);
                if (pMatch) {
                    const version = parseInt(pMatch[2], 10);
                    if (version > maxVersion) {
                        maxVersion = version;
                    }
                }
            });
            
            // If base name exists without version, that counts as v1
            if (matchingPersonas.some(p => p.personaName === baseNameWithoutVersion)) {
                maxVersion = Math.max(maxVersion, 1);
            }
            
            const nextVersion = maxVersion + 1;
            return `${baseNameWithoutVersion} v${nextVersion}`;
        },
        async createVersionedPersona() {
            if (!this.selectedPersona || this.isSavingPersona) return;
            
            // Validate prompt is not empty
            if (!this.editablePrompt.trim()) {
                this.saveStatusMessage = 'Error: Prompt cannot be empty';
                this.clearStatusAfterDelay();
                return;
            }
            
            this.isSavingPersona = true;
            this.saveStatusMessage = '';
            
            try {
                // Generate next version name
                const newName = this.getNextVersionName(this.selectedPersona.personaName);
                
                // Create new persona with modified prompt
                const payload = {
                    personaName: newName,
                    description: this.selectedPersona.description || '',
                    userPrompt: this.editablePrompt.trim(),
                    selectedTools: this.selectedPersona.selectedTools,
                    outputMode: this.selectedPersona.outputMode,
                    downloadFormat: this.selectedPersona.downloadFormat || null,
                    llmModel: this.selectedPersona.llmModel,
                    outputFields: this.selectedPersona.outputFields || []
                };
                
                const response = await klcService.createPersona(
                    this.projectName,
                    this.projectVersion,
                    payload
                );
                
                if (response.success && response.data?.persona) {
                    const newPersona = response.data.persona;

                    // Update node to reference new persona
                    this.nodeProps.personaId = newPersona.personaId;
                    this.nodeProps.personaName = newPersona.personaName;
                    this.nodeProps.outputMode = newPersona.outputMode;
                    this.nodeProps.downloadFormat = newPersona.downloadFormat;
                    this.nodeProps.lastKnownUserPrompt = newPersona.userPrompt;

                    // Update cached snapshot to match the new persona so loadPersonas()
                    // does not trigger a false "persona updated" warning. The user just
                    // intentionally created this version — only the prompt changed.
                    if (this.nodeProps.cachedPDF) {
                        this.nodeProps.cachedPDF.personaSnapshot = {
                            userPrompt: newPersona.userPrompt,
                            outputMode: newPersona.outputMode,
                            downloadFormat: newPersona.downloadFormat,
                            llmModel: newPersona.llmModel,
                            selectedTools: newPersona.selectedTools,
                            outputFields: newPersona.outputFields || []
                        };
                        // Align cachedAt with the new persona's updatedAt so the
                        // timestamp comparison in loadPersonas() does not flag it
                        if (newPersona.updatedAt) {
                            this.nodeProps.cachedPDF.cachedAt = newPersona.updatedAt;
                        }
                    }

                    // Update local state
                    this.originalPrompt = this.editablePrompt;
                    this.promptModified = false;
                    this.personaUpdated = false;
                    this.saveStatusMessage = `Saved as "${newName}"`;
                    this.clearStatusAfterDelay();

                    // Reload personas list to include new version
                    await this.loadPersonas();
                    
                    console.log('[Agent Properties] Created versioned persona:', newName);
                } else {
                    throw new Error(response.error?.error || 'Failed to create new persona version');
                }
            } catch (error) {
                console.error('[Agent Properties] Error creating versioned persona:', error);
                this.saveStatusMessage = 'Error: ' + (error.message || 'Failed to save');
                this.clearStatusAfterDelay();
            } finally {
                this.isSavingPersona = false;
            }
        },
        clearStatusAfterDelay() {
            if (this.saveStatusTimeout) {
                clearTimeout(this.saveStatusTimeout);
            }
            this.saveStatusTimeout = setTimeout(() => {
                this.saveStatusMessage = '';
            }, 3000);
        },
        saveNodeProperties() {
            const np = this.nodeProps;

            // Validate required fields
            if (!np.alias || np.alias.trim() === '') {
                return { success: false, err: 'Alias is required' };
            }

            if (!np.personaId) {
                return { success: false, err: 'Please select a persona' };
            }

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.selectedNode.id;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);
            
            return { success: true };
        },
        
        getModelDisplayName(modelId) {
            if (!modelId || modelId === 'default') return 'Default';
            
            // Pattern matching for common model names with dynamic version extraction
            const patterns = [
                { 
                    pattern: /sonnet[_-](\d+)[_-](\d+)/i, 
                    formatter: (match) => `Sonnet ${match[1]}.${match[2]}`
                },
                { 
                    pattern: /haiku[_-](\d+)[_-](\d+)/i, 
                    formatter: (match) => `Haiku ${match[1]}.${match[2]}`
                },
                { pattern: /llama3?[_-]3.*70b/i, displayName: 'Llama 3.3 70B' },
                { pattern: /nova[_-]2[_-]lite/i, displayName: 'Nova 2 Lite' }
            ];
            
            for (const { pattern, displayName, formatter } of patterns) {
                const match = pattern.exec(modelId);
                if (match) {
                    return formatter ? formatter(match) : displayName;
                }
            }
            
            return modelId;
        },
        getChangeChipColor(changeType) {
            const colorMap = {
                'prompt': 'blue',
                'outputMode': 'green',
                'format': 'grey',
                'model': 'purple',
                'schema': 'grey',
                'toolsAdded': 'success',
                'toolsRemoved': 'error',
                'general': 'grey'
            };
            return colorMap[changeType] || 'grey';
        },
        getChangeIcon(changeType) {
            const iconMap = {
                'outputMode': 'mdi-file-swap',
                'format': 'mdi-file-document-outline',
                'model': 'mdi-brain',
                'schema': 'mdi-table-cog',
                'toolsAdded': 'mdi-plus-circle',
                'toolsRemoved': 'mdi-minus-circle',
                'general': 'mdi-information'
            };
            return iconMap[changeType] || 'mdi-information';
        }
    }
}
</script>

<style scoped>
.btn-expand-textarea {
    position: absolute;
    bottom: 5px;
    right: 5px;
    z-index: 1;
    font-size: 12px;
    width: 40px;
    height: 40px;
}

.persona-details-card {
    border-color: rgba(0, 0, 0, 0.38) !important;
    border-width: 1px !important;
}

.tool-count-badge {
    color: rgba(0, 0, 0, 0.87);
    border: 1px solid rgba(0, 0, 0, 0.38);
    padding: 2px 8px;
    border-radius: 4px;
}

.persona-change-chip {
    white-space: normal !important;
    height: auto !important;
    padding: 4px 8px !important;
}
</style>
