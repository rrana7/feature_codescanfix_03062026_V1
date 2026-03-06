<template>
<v-container fluid class="pt-4 px-4 pb-2 personas-container">
    
    <!-- No project selected -->
    <v-card v-if="!projectName" class="pa-8 text-center" variant="tonal">
        <v-icon size="64" color="grey-lighten-1">mdi-robot-outline</v-icon>
        <v-card-title>No Project Selected</v-card-title>
        <v-card-subtitle>Select a project to manage personas.</v-card-subtitle>
    </v-card>

    <!-- Main content when project is selected -->
    <div v-else>
        <!-- Header -->
        <v-row v-if="personas.length > 0 && !createMode && !editMode" class="mb-4" align="center">
            <v-col>
                <h2 class="text-h5">
                    <v-icon class="mr-2">mdi-robot-outline</v-icon>
                    Personas
                </h2>
                <p class="text-subtitle-2 text-grey mt-1">Define agent personas with prompts, tools, and output configuration.</p>
            </v-col>
            <v-col cols="auto">
                <v-btn variant="plain" density="comfortable" size="small" prepend-icon="mdi-plus" @click="openCreateForm">
                    New Persona
                </v-btn>
            </v-col>
        </v-row>

        <!-- Empty State (No Personas) -->
        <div v-if="personas.length === 0 && !createMode && !editMode" class="d-flex flex-column align-center justify-center" style="min-height: 500px;">
            <v-icon size="100" color="grey-lighten-1" class="mb-6">mdi-robot-outline</v-icon>
            <h3 class="text-h5 text-grey mb-3">No Agent Personas Available</h3>
            <p class="text-body-1 text-grey mb-6">Create your first agent persona to define AI agents with custom prompts and tools</p>
            <v-btn
                color="primary"
                size="large"
                variant="flat"
                prepend-icon="mdi-plus"
                @click="openCreateForm"
            >
                Create Agent Persona
            </v-btn>
        </div>

        <!-- ====== LIST VIEW ====== -->
        <div v-if="!createMode && !editMode && personas.length > 0">
            <!-- Search Bar and Actions -->
            <div class="px-2 pt-0 pb-4">
                <v-row>
                    <v-col cols="6">
                        <v-text-field v-model="search" label="Search personas" prepend-inner-icon="mdi-magnify" variant="outlined" hide-details density="compact" single-line clearable></v-text-field>
                    </v-col>
                    <v-col cols="6" class="d-flex justify-end align-center">
                        <v-btn variant="plain" density="comfortable" size="small" prepend-icon="mdi-refresh" @click="loadPersonas">
                            Refresh
                        </v-btn>
                    </v-col>
                </v-row>
            </div>

            <!-- Personas Table -->
            <v-card class="pa-0 mb-4 border-sm" variant="plain">
                <div class="px-4 pt-2">
                    <v-data-table :headers="tableHeaders" :items="personas" :search="search" :loading="loading" no-data-text="No personas found. Create one to get started." class="personas-table" :items-per-page="10">
                    <!-- Output Mode column -->
                    <template v-slot:item.outputMode="{ item }">
                        <div class="d-flex justify-center">
                            <v-chip size="small" :color="item.outputMode === 'tabular' ? 'green' : 'blue'" variant="tonal">
                                {{ item.outputMode === 'tabular' ? 'Tabular' : 'Document' }}
                            </v-chip>
                        </div>
                    </template>

                    <!-- Model column -->
                    <template v-slot:item.llmModel="{ item }">
                        <div class="d-flex justify-center">
                            <v-chip v-if="item.llmModel" size="small" color="purple" variant="tonal">
                                <v-icon size="16" start>mdi-brain</v-icon>
                                {{ getModelDisplayName(item.llmModel) }}
                            </v-chip>
                            <span v-else class="text-body-2 text-grey">Default</span>
                        </div>
                    </template>

                    <!-- Format column -->
                    <template v-slot:item.downloadFormat="{ item }">
                        <div class="d-flex justify-center">
                            <v-chip v-if="item.downloadFormat || item.outputMode === 'tabular'" size="small" variant="tonal">
                                {{ (item.downloadFormat || (item.outputMode === 'tabular' ? 'csv' : '')).toUpperCase() }}
                            </v-chip>
                            <span v-else class="text-body-2 text-grey">—</span>
                        </div>
                    </template>

                    <!-- Tools column -->
                    <template v-slot:item.selectedTools="{ item }">
                        <div class="d-flex justify-center" style="cursor: pointer;" @click="viewPersonaTools(item)">
                            <div>
                                <v-chip v-for="group in getGroupsForPersona(item)" :key="group.id" size="small" class="mr-1" variant="outlined">
                                    <v-icon start size="small">{{ group.icon }}</v-icon>
                                    {{ group.name }}
                                </v-chip>
                            </div>
                        </div>
                    </template>

                    <!-- Schema column -->
                    <template v-slot:item.outputFields="{ item }">
                        <div v-if="item.outputFields && item.outputFields.length > 0" class="d-flex justify-center" style="cursor: pointer;" @click="viewOutputFields(item)">
                            <v-chip size="small" variant="tonal">
                                {{ item.outputFields.length }} field{{ item.outputFields.length !== 1 ? 's' : '' }}
                            </v-chip>
                        </div>
                        <div v-else class="text-caption text-grey text-center">—</div>
                    </template>

                    <!-- Actions column -->
                    <template v-slot:item.actions="{ item }">
                        <div class="d-flex justify-center">
                            <v-tooltip location="bottom">
                                <template v-slot:activator="{ props }">
                                    <v-btn
                                        icon
                                        size="small"
                                        variant="text"
                                        v-bind="props"
                                        @click.stop="openEditForm(item)"
                                    >
                                        <v-icon size="small">mdi-pencil</v-icon>
                                    </v-btn>
                                </template>
                                <span>Edit Persona</span>
                            </v-tooltip>
                            
                            <v-tooltip location="bottom">
                                <template v-slot:activator="{ props }">
                                    <v-btn
                                        icon
                                        size="small"
                                        variant="text"
                                        v-bind="props"
                                        @click.stop="confirmDelete(item)"
                                    >
                                        <v-icon size="small">mdi-delete</v-icon>
                                    </v-btn>
                                </template>
                                <span>Delete Persona</span>
                            </v-tooltip>
                        </div>
                    </template>

                    <!-- Updated At column -->
                    <template v-slot:item.updatedAt="{ item }">
                        {{ formatDate(item.updatedAt) }}
                    </template>
                </v-data-table>
                </div>
            </v-card>
        </div>

        <!-- ====== CREATE / EDIT FORM ====== -->
        <div v-if="createMode || editMode">
            <!-- Form Header -->
            <div class="d-flex align-center mb-4">
                <v-btn icon variant="text" class="mr-2" @click="cancelForm">
                    <v-icon>mdi-arrow-left</v-icon>
                </v-btn>
                <div>
                    <h2 class="text-h5">{{ editMode ? 'Edit Persona' : 'New Persona' }}</h2>
                    <p class="text-caption text-grey mt-0">Configure an agent persona with prompts, tools, and output settings</p>
                </div>
            </div>
            
            <v-form ref="personaForm" v-model="isFormValid">
                <!-- Row 1: Identity Card — full width horizontal bar -->
                <v-card class="mb-4 section-card section-identity" variant="outlined">
                    <div class="section-header section-header-identity">
                        <div class="section-icon-badge badge-identity">
                            <v-icon size="18" color="white">mdi-card-account-details-outline</v-icon>
                        </div>
                        <span class="text-subtitle-2 font-weight-bold">Identity &amp; Configuration</span>
                    </div>
                    <div class="pa-4">
                        <v-row>
                            <v-col cols="12" md="3">
                                <v-label class="mb-2 font-weight-medium text-caption">Persona Name <span class="text-red">*</span></v-label>
                                <v-text-field v-model="form.personaName" variant="outlined" density="compact" :rules="[rules.required, rules.maxLength(100)]" counter="100" placeholder="e.g., Data Analyst"></v-text-field>
                            </v-col>
                            <v-col cols="12" md="3">
                                <v-label class="mb-2 font-weight-medium text-caption">Output Mode <span class="text-red">*</span></v-label>
                                <v-btn-toggle v-model="form.outputMode" mandatory density="compact" variant="outlined" divided class="w-100">
                                    <v-btn value="tabular" class="flex-grow-1 text-none">
                                        <v-icon start size="small">mdi-table</v-icon>
                                        Tabular
                                    </v-btn>
                                    <v-btn value="document" class="flex-grow-1 text-none">
                                        <v-icon start size="small">mdi-file-document-outline</v-icon>
                                        Document
                                    </v-btn>
                                </v-btn-toggle>
                                <p class="text-caption text-grey mt-2 mb-0" v-if="form.outputMode === 'tabular'">Structured rows &amp; columns — best for reports, datasets, and tabular data.</p>
                                <p class="text-caption text-grey mt-2 mb-0" v-else>Free-form text output — best for summaries, analyses, and narrative content.</p>
                            </v-col>
                            <v-col cols="6" md="2">
                                <v-label class="mb-2 font-weight-medium text-caption">Format{{ form.outputMode === 'document' ? ' *' : '' }}</v-label>
                                <v-select v-model="form.downloadFormat" :items="currentFormatOptions" variant="outlined" density="compact" :rules="form.outputMode === 'document' ? [rules.required] : []" clearable :placeholder="form.outputMode === 'tabular' ? 'CSV' : 'Select...'">
                                    <template v-slot:item="{ item, props: itemProps }">
                                        <v-list-item v-bind="itemProps"></v-list-item>
                                    </template>
                                </v-select>
                            </v-col>
                            <v-col cols="6" md="2">
                                <v-label class="mb-2 font-weight-medium text-caption">Model</v-label>
                                <v-select v-model="form.llmModel" :items="modelOptions" item-title="name" item-value="id" variant="outlined" density="compact" clearable :placeholder="modelPlaceholder">
                                    <template v-slot:item="{ item, props: itemProps }">
                                        <v-list-item v-bind="itemProps"></v-list-item>
                                    </template>
                                </v-select>
                            </v-col>
                            
                        </v-row>
                        <v-row>
                            <v-col cols="12" md="4">
                                <v-label class="mb-2 font-weight-medium text-caption">Description</v-label>
                                <v-textarea v-model="form.description" variant="outlined" density="compact" rows="3" auto-grow placeholder="Optional description to provide more context about this persona."></v-textarea>
                            </v-col>
                        </v-row>
                    </div>
                </v-card>

                <!-- Row 2: Three-column layout -->
                <v-row>
                    <!-- Column 1: Agent Prompt -->
                    <v-col cols="12" md="4">
                        <v-card class="section-card section-prompt fill-height" variant="outlined">
                            <div class="section-header section-header-prompt">
                                <div class="section-icon-badge badge-prompt">
                                    <v-icon size="18" color="white">mdi-text</v-icon>
                                </div>
                                <span class="text-subtitle-2 font-weight-bold">Agent Prompt</span>
                                <v-spacer></v-spacer>
                                <v-tooltip v-if="envParameters?.enableGenAI === 'yes'" text="Generate prompt using AI" location="top">
                                    <template v-slot:activator="{ props }">
                                        <v-btn icon size="x-small" variant="text" v-bind="props" @click="openGeneratePromptDialog">
                                            <v-icon size="20">mdi-creation</v-icon>
                                        </v-btn>
                                    </template>
                                </v-tooltip>
                            </div>
                            <div class="pa-4">
                                <v-textarea v-model="form.userPrompt" variant="outlined" density="compact" rows="14" auto-grow :rules="[rules.required]" placeholder="Describe what the agent should do. This prompt will guide the LLM agent when executing this persona." hide-details="auto"></v-textarea>
                            </div>
                        </v-card>
                    </v-col>

                    <!-- Column 2: Tools -->
                    <v-col cols="12" md="4">
                        <v-card class="section-card section-tools fill-height" variant="outlined">
                            <div class="section-header section-header-tools">
                                <div class="section-icon-badge badge-tools">
                                    <v-icon size="18" color="white">mdi-wrench</v-icon>
                                </div>
                                <span class="text-subtitle-2 font-weight-bold">Tools</span>
                                <v-chip size="x-small" class="ml-2" color="teal" variant="tonal">
                                    {{ form.selectedGroups.length }} selected
                                </v-chip>
                            </div>
                            <div class="pa-4">
                                <v-alert
                                    v-if="createMode"
                                    type="info"
                                    density="compact"
                                    variant="tonal"
                                    class="mb-3 text-body-2"
                                    text="Default Tool is pre-selected. Add or remove tools as needed."
                                ></v-alert>

                                <div class="d-flex flex-column ga-2">
                                    <v-card v-for="group in toolGroups" :key="group.id" variant="outlined" :class="['tool-card pa-2 pl-1', { 'tool-card-selected': isGroupSelected(group.id) }]" @click="toggleGroup(group.id)">
                                        <div class="d-flex align-start">
                                            <v-checkbox-btn :model-value="isGroupSelected(group.id)" @click.stop="toggleGroup(group.id)" density="compact" hide-details class="tool-checkbox flex-shrink-0"></v-checkbox-btn>
                                            <div class="flex-grow-1">
                                                <div class="d-flex align-center ga-2">
                                                    <v-icon size="small" color="grey">{{ group.icon }}</v-icon>
                                                    <span class="text-body-2 font-weight-medium">{{ group.name }}</span>
                                                    <v-tooltip location="top">
                                                        <template v-slot:activator="{ props }">
                                                            <v-btn
                                                                icon
                                                                size="x-small"
                                                                variant="text"
                                                                v-bind="props"
                                                                @click.stop="viewGroupTools(group)"
                                                                class="ml-auto"
                                                            >
                                                                <v-icon size="medium">mdi-information-outline</v-icon>
                                                            </v-btn>
                                                        </template>
                                                        <span>View capabilities</span>
                                                    </v-tooltip>
                                                </div>
                                                <div class="text-caption text-grey mt-1" v-if="group.description">{{ group.description }}</div>
                                            </div>
                                        </div>
                                    </v-card>
                                </div>
                                
                                <v-alert
                                    v-if="form.selectedGroups.length === 0"
                                    type="warning"
                                    density="compact"
                                    class="mt-3"
                                    text="At least one tool must be selected"
                                ></v-alert>
                            </div>
                        </v-card>
                    </v-col>

                    <!-- Column 3: Output Schema -->
                    <v-col cols="12" md="4">
                        <v-card class="section-card section-schema fill-height" variant="outlined">
                            <div class="section-header section-header-schema">
                                <div class="section-icon-badge badge-schema">
                                    <v-icon size="18" color="white">mdi-code-json</v-icon>
                                </div>
                                <span class="text-subtitle-2 font-weight-bold">Output Schema</span>
                                <v-chip v-if="form.outputFields.length > 0" size="x-small" class="ml-2" color="deep-purple" variant="tonal">
                                    {{ form.outputFields.length }} field{{ form.outputFields.length !== 1 ? 's' : '' }}
                                </v-chip>
                            </div>
                            <div class="pa-4">
                                <p class="text-caption text-grey mb-3">Define the fields the agent must return. Leave empty for free-form output.</p>

                                <div v-for="(field, index) in form.outputFields" :key="index" class="schema-field-row mb-2">
                                    <v-text-field
                                        v-model="field.fieldName"
                                        variant="outlined"
                                        density="compact"
                                        placeholder="Field name"
                                        hide-details="auto"
                                        :rules="[rules.required, v => !isDuplicateFieldName(v, index) || 'Duplicate']"
                                        class="schema-field-name"
                                    ></v-text-field>
                                    <v-select
                                        v-model="field.fieldType"
                                        :items="fieldTypeOptions"
                                        variant="outlined"
                                        density="compact"
                                        hide-details
                                        class="schema-field-type"
                                    ></v-select>
                                    <v-text-field
                                        v-model="field.fieldDescription"
                                        variant="outlined"
                                        density="compact"
                                        placeholder="Description"
                                        hide-details
                                        class="schema-field-desc"
                                    ></v-text-field>
                                    <v-btn icon size="x-small" variant="text" color="grey" @click="removeOutputField(index)">
                                        <v-icon size="small">mdi-close</v-icon>
                                    </v-btn>
                                </div>

                                <v-btn
                                    v-if="form.outputFields.length < 50"
                                    variant="tonal"
                                    density="compact"
                                    size="small"
                                    color="deep-purple"
                                    prepend-icon="mdi-plus"
                                    @click="addOutputField"
                                    class="mt-1"
                                >
                                    Add Field
                                </v-btn>

                                <v-alert
                                    v-if="form.outputFields.length >= 50"
                                    type="info"
                                    density="compact"
                                    variant="tonal"
                                    class="mt-2"
                                    text="Maximum of 50 output fields reached."
                                ></v-alert>
                            </div>
                        </v-card>
                    </v-col>
                </v-row>
            </v-form>

            <div class="d-flex justify-end mt-4">
                <v-btn variant="text" class="mr-2" @click="cancelForm" :disabled="saving">Cancel</v-btn>
                <v-btn variant="text" :loading="saving" :disabled="!isFormValid || form.selectedGroups.length === 0 || (editMode && !hasFormChanged)" @click="savePersona">
                    {{ editMode ? 'Update' : 'Create' }}
                </v-btn>
            </div>
        </div>
    </div>

    <!-- Tools Dialog (for persona list view) -->
    <v-dialog v-model="toolsDialog" max-width="600">
        <v-card>
            <v-card-title>
                <v-icon class="mr-2">mdi-wrench</v-icon>
                Tools for {{ selectedPersonaTools?.personaName }}
            </v-card-title>
            <v-divider></v-divider>
            <v-card-text>
                <div class="d-flex flex-column ga-2">
                    <v-card
                        v-for="group in getGroupsForPersona(selectedPersonaTools)"
                        :key="group.id"
                        variant="outlined"
                        class="pa-3 tool-border-light"
                    >
                        <div class="d-flex align-start">
                            <v-icon class="mr-3 flex-shrink-0" color="grey">{{ group.icon }}</v-icon>
                            <div class="flex-grow-1" style="min-width: 0;">
                                <div class="text-body-2 font-weight-medium mb-1 text-wrap">
                                    {{ group.name }}
                                </div>
                                <div class="text-caption text-grey text-wrap">
                                    {{ group.description }}
                                </div>
                            </div>
                        </div>
                    </v-card>
                </div>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="toolsDialog = false">Close</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <!-- Tool Capabilities Dialog (for create/edit form) -->
    <v-dialog v-model="viewGroupToolsDialog" max-width="600">
        <v-card>
            <v-card-title class="d-flex align-center">
                <v-icon class="mr-2" color="grey">{{ selectedGroupForTools?.icon }}</v-icon>
                {{ selectedGroupForTools?.name }}
            </v-card-title>
            <v-card-subtitle v-if="selectedGroupForTools?.description" class="mt-2">
                {{ selectedGroupForTools.description }}
            </v-card-subtitle>
            <v-divider class="mt-3"></v-divider>
            <v-card-text>
                <div class="text-subtitle-2 text-grey mb-3">
                    Capabilities:
                </div>
                <v-list density="compact">
                    <v-list-item
                        v-for="capability in getToolCapabilities(selectedGroupForTools)"
                        :key="capability.title"
                        class="px-2"
                    >
                        <template v-slot:prepend>
                            <v-icon size="small" class="mr-2">mdi-check-circle-outline</v-icon>
                        </template>
                        <v-list-item-title class="text-body-2 font-weight-medium">
                            {{ capability.title }}
                        </v-list-item-title>
                        <v-list-item-subtitle class="text-caption">
                            {{ capability.description }}
                        </v-list-item-subtitle>
                    </v-list-item>
                </v-list>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="viewGroupToolsDialog = false">Close</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <!-- Output Fields Dialog (for persona list view) -->
    <v-dialog v-model="outputFieldsDialog" max-width="600">
        <v-card>
            <v-card-title>
                <v-icon class="mr-2">mdi-code-json</v-icon>
                Output Schema for {{ selectedOutputFieldsPersona?.personaName }}
            </v-card-title>
            <v-divider></v-divider>
            <v-card-text>
                <v-table density="compact" v-if="selectedOutputFieldsPersona?.outputFields?.length > 0">
                    <thead>
                        <tr>
                            <th>Field Name</th>
                            <th>Type</th>
                            <th>Description</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="field in selectedOutputFieldsPersona.outputFields" :key="field.fieldName">
                            <td class="font-weight-medium">{{ field.fieldName }}</td>
                            <td>
                                <v-chip size="small" variant="tonal">{{ field.fieldType }}</v-chip>
                            </td>
                            <td class="text-caption text-grey">{{ field.fieldDescription || '—' }}</td>
                        </tr>
                    </tbody>
                </v-table>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="outputFieldsDialog = false">Close</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
    
    <!-- Delete Confirmation Dialog -->
    <v-dialog v-model="deleteDialog" max-width="500">
        <v-card>
            <v-card-title>Delete Persona</v-card-title>
            <v-divider></v-divider>
            <v-card-text>
                Are you sure you want to delete persona <strong>{{ personaToDelete?.personaName }}</strong>?
                This action cannot be undone.
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="deleteDialog = false">Cancel</v-btn>
                <v-btn color="error" variant="flat" @click="deletePersona" :loading="deleting">Delete</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <!-- Generate Prompt Dialog -->
    <v-dialog v-model="generatePromptDialog" max-width="700" persistent>
        <v-card>
            <v-card-title>
                <v-icon class="mr-2">mdi-robot-outline</v-icon>
                Generate Agent Prompt with AI
            </v-card-title>
            <v-card-text>
                <p class="mb-4">Generate an optimized agent prompt based on the selected tools and output mode.</p>
                
                <!-- Error Alert -->
                <v-alert v-if="generateError" type="error" variant="tonal" closable @click:close="generateError = ''" class="mb-4">
                    {{ generateError }}
                </v-alert>
                
                <!-- Prompt Action -->
                <v-label class="mb-2 font-weight-medium">Prompt Action</v-label>
                <v-radio-group v-model="promptAction" class="mb-4">
                    <v-radio 
                        v-for="option in promptActionOptions" 
                        :key="option.value" 
                        :value="option.value"
                        :disabled="option.value === 'refine' && (!form.userPrompt || !form.userPrompt.trim())"
                    >
                        <template v-slot:label>
                            <div>
                                <span class="font-weight-medium">{{ option.title }}</span>
                                <div class="text-caption text-grey">
                                    {{ option.description }}
                                    <span v-if="option.value === 'refine' && (!form.userPrompt || !form.userPrompt.trim())" class="text-warning"> (requires existing prompt)</span>
                                </div>
                            </div>
                        </template>
                    </v-radio>
                </v-radio-group>
                
                <!-- Generation Mode -->
                <v-label class="mb-2 font-weight-medium">Generation Mode</v-label>
                <v-radio-group v-model="generationMode" class="mb-4">
                    <v-radio v-for="option in generateModeOptions" :key="option.value" :value="option.value">
                        <template v-slot:label>
                            <div>
                                <span class="font-weight-medium">{{ option.title }}</span>
                                <div class="text-caption text-grey">{{ option.description }}</div>
                            </div>
                        </template>
                    </v-radio>
                </v-radio-group>
                
                <!-- Custom Context (if custom mode) -->
                <div v-if="generationMode === 'custom'">
                    <v-label class="mb-2 font-weight-medium">Additional Context</v-label>
                    <v-textarea
                        v-model="generateContext"
                        variant="outlined"
                        density="comfortable"
                        rows="4"
                        placeholder="Provide any additional context or requirements for the agent..."
                    ></v-textarea>
                </div>
                
                <v-alert type="info" variant="tonal" density="compact" class="mt-3">
                    The generated prompt will consider: {{ form.selectedGroups.length }} tool group(s) and {{ form.outputMode }} output mode
                </v-alert>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeGeneratePromptDialog" :disabled="generatingPrompt">Cancel</v-btn>
                <v-btn color="primary" variant="flat" @click="executeGeneratePrompt" :loading="generatingPrompt">
                    <v-icon class="mr-2">mdi-creation</v-icon>
                    Generate
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>

    <!-- Snackbar for messages -->
    <v-snackbar v-model="snackbar.show" :color="snackbar.color" :timeout="3000" location="bottom">
        <div class="text-center">
            {{ snackbar.text }}
        </div>
    </v-snackbar>
</v-container>
</template>

<script>
import klcService from '@/klcService';

export default {
    name: 'Personas',
    data() {
        return {
            // View state
            createMode: false,
            editMode: false,
            loading: false,
            saving: false,
            deleting: false,

            // List view
            search: '',
            personas: [],
            // Table headers
            tableHeaders: [
                { title: 'Name', key: 'personaName', sortable: true },
                { title: 'Description', key: 'description', sortable: false },
                { title: 'Output Mode', key: 'outputMode', sortable: true, align: 'center' },
                { title: 'Model', key: 'llmModel', sortable: true, align: 'center' },
                { title: 'Format', key: 'downloadFormat', sortable: true, align: 'center' },
                { title: 'Schema', key: 'outputFields', sortable: false, align: 'center' },
                { title: 'Tools', key: 'selectedTools', sortable: false, align: 'center' },
                { title: 'Last Updated', key: 'updatedAt', sortable: true },
                { title: 'Actions', key: 'actions', sortable: false, align: 'center' }
            ],

            // Form
            isFormValid: false,
            form: {
                personaName: '',
                description: '',
                userPrompt: '',
                llmModel: null,
                outputMode: 'tabular',
                downloadFormat: null,
                selectedGroups: [],
                outputFields: []
            },
            originalFormData: null,
            editingPersonaId: null,

            // Tool groups from API
            toolGroups: [],

            // Options
            tabularFormatOptions: [
                { title: 'CSV', value: 'csv' },
                { title: 'JSON', value: 'json' },
                { title: 'Parquet', value: 'parquet' },
                { title: 'SQL', value: 'sql' },
                { title: 'Excel (XLSX)', value: 'xlsx' }
            ],
            documentFormatOptions: [
                { title: 'PDF', value: 'pdf' },
                { title: 'Word (DOCX)', value: 'docx' },
                { title: 'XML', value: 'xml' }
            ],

            // Output field type options
            fieldTypeOptions: [
                { title: 'Text', value: 'text' },
                { title: 'Number', value: 'number' },
                { title: 'Boolean', value: 'boolean' },
                { title: 'Date', value: 'date' }
            ],
            
            // Model options (loaded from backend)
            modelOptions: [],
            defaultModel: null,

            // Delete dialog
            deleteDialog: false,
            personaToDelete: null,

            // Generate prompt dialog
            generatePromptDialog: false,
            generatingPrompt: false,
            promptAction: 'new',
            generationMode: 'simple',
            generateContext: '',
            generateError: '',
            promptActionOptions: [
                { title: 'Generate New', value: 'new', description: 'Create a fresh prompt from scratch' },
                { title: 'Refine Existing', value: 'refine', description: 'Improve and enhance the current prompt' }
            ],
            generateModeOptions: [
                { title: 'Simple', value: 'simple', description: 'Basic agent capabilities (2-4 sentences)' },
                { title: 'Detailed', value: 'detailed', description: 'Comprehensive instructions (1-2 paragraphs)' },
                { title: 'Custom Context', value: 'custom', description: 'Provide your own context' }
            ],
            
            // Tools dialog
            toolsDialog: false,
            selectedPersonaTools: null,
            
            // Group tools dialog (for create/edit form)
            viewGroupToolsDialog: false,
            selectedGroupForTools: null,

            // Output fields dialog (for list view)
            outputFieldsDialog: false,
            selectedOutputFieldsPersona: null,

            // Snackbar
            snackbar: { show: false, text: '', color: 'success' },

            // Validation rules
            rules: {
                required: v => !!v || 'This field is required',
                maxLength: (max) => v => (!v || v.length <= max) || `Max ${max} characters`
            }
        };
    },
    computed: {
        projectName() {
            return this.$store.state.projectName;
        },
        projectVersion() {
            return this.$store.state.projectVersion;
        },
        currentFormatOptions() {
            return this.form.outputMode === 'tabular' ? this.tabularFormatOptions : this.documentFormatOptions;
        },
        defaultGroupIds() {
            return this.toolGroups.filter(g => g.isDefault).map(g => g.id);
        },
        envParameters() {
            return this.$store.state.envParameters;
        },
        modelPlaceholder() {
            return this.defaultModel ? `Default: ${this.defaultModel.name}` : 'Default: System Default';
        },
        hasFormChanged() {
            if (!this.editMode || !this.originalFormData) return true;
            
            // Compare each field
            const current = this.form;
            const original = this.originalFormData;
            
            if (current.personaName !== original.personaName) return true;
            if (current.description !== original.description) return true;
            if (current.userPrompt !== original.userPrompt) return true;
            if (current.llmModel !== original.llmModel) return true;
            if (current.outputMode !== original.outputMode) return true;
            if (current.downloadFormat !== original.downloadFormat) return true;
            
            // Compare selected groups (arrays)
            if (current.selectedGroups.length !== original.selectedGroups.length) return true;
            const currentGroups = [...current.selectedGroups].sort();
            const originalGroups = [...original.selectedGroups].sort();
            for (let i = 0; i < currentGroups.length; i++) {
                if (currentGroups[i] !== originalGroups[i]) return true;
            }
            
            // Compare output fields
            if (current.outputFields.length !== original.outputFields.length) return true;
            for (let i = 0; i < current.outputFields.length; i++) {
                const c = current.outputFields[i];
                const o = original.outputFields[i];
                if (c.fieldName !== o.fieldName || c.fieldType !== o.fieldType || c.fieldDescription !== o.fieldDescription) return true;
            }
            
            return false;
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
        'form.outputMode'(newMode, oldMode) {
            if (oldMode && newMode !== oldMode) {
                this.form.downloadFormat = null;
            }
        }
    },
    async mounted() {
        await this.loadPersonas();
        await this.loadToolGroups();
        await this.loadModelOptions();
    },
    methods: {
        // ============ Data Loading ============

        async loadPersonas() {
            if (!this.projectName || !this.projectVersion) {
                this.personas = [];
                return;
            }
            this.loading = true;
            try {
                const response = await klcService.getPersonas(this.projectName, this.projectVersion);
                if (response.success && response.data) {
                    this.personas = Array.isArray(response.data) ? response.data : [];
                } else {
                    this.personas = [];
                }
            } catch (err) {
                console.error('[Personas] Error loading personas:', err);
                this.personas = [];
            } finally {
                this.loading = false;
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
                    // Filter out execution_results tool group as it's automatically available
                    const allGroups = Array.isArray(response.data) ? response.data : [];
                    this.toolGroups = allGroups.filter(group => group.id !== 'execution_results');
                } else {
                    this.toolGroups = [];
                }
            } catch (err) {
                console.error('[Personas] Error loading tool groups:', err);
                this.toolGroups = [];
            }
        },

        async loadModelOptions() {
            try {
                const response = await klcService.getAvailableModels();
                if (response.success && response.data) {
                    this.modelOptions = Array.isArray(response.data.models) ? response.data.models : [];
                    this.defaultModel = response.data.default || null;
                } else {
                    this.modelOptions = [];
                    this.defaultModel = null;
                }
            } catch (err) {
                console.error('[Personas] Error loading model options:', err);
                this.modelOptions = [];
                this.defaultModel = null;
            }
        },

        // ============ Form Management ============

        openCreateForm() {
            this.createMode = true;
            this.editMode = false;
            this.editingPersonaId = null;
            this.resetForm();
            // Pre-select tool groups
            this.form.selectedGroups = [...this.defaultGroupIds];
        },

        openEditForm(persona) {
            this.editMode = true;
            this.createMode = false;
            this.editingPersonaId = persona.personaId;
            this.form.personaName = persona.personaName;
            this.form.description = persona.description || '';
            this.form.userPrompt = persona.userPrompt;
            this.form.llmModel = persona.llmModel || (this.defaultModel ? this.defaultModel.id : null);
            this.form.outputMode = persona.outputMode || 'tabular';
            if (!persona.downloadFormat && persona.outputMode === 'tabular') {
                this.form.downloadFormat = 'csv';
            } else {
                this.form.downloadFormat = persona.downloadFormat || null;
            }
            
            // Reverse-map individual tools to group IDs
            this.form.selectedGroups = this.toolsToGroupIds(persona.selectedTools || []);

            // Load output fields
            this.form.outputFields = (persona.outputFields || []).map(f => ({
                fieldName: f.fieldName || '',
                fieldType: f.fieldType || 'text',
                fieldDescription: f.fieldDescription || ''
            }));
            
            // Store original form data for change detection
            this.originalFormData = {
                personaName: this.form.personaName,
                description: this.form.description,
                userPrompt: this.form.userPrompt,
                llmModel: this.form.llmModel,
                outputMode: this.form.outputMode,
                downloadFormat: this.form.downloadFormat,
                selectedGroups: [...this.form.selectedGroups],
                outputFields: this.form.outputFields.map(f => ({ ...f }))
            };
        },

        cancelForm() {
            this.createMode = false;
            this.editMode = false;
            this.editingPersonaId = null;
            this.originalFormData = null;
            this.resetForm();
        },

        resetForm() {
            this.form = {
                personaName: '',
                description: '',
                userPrompt: '',
                llmModel: null,
                outputMode: 'tabular',
                downloadFormat: null,
                selectedGroups: [],
                outputFields: []
            };
            this.originalFormData = null;
            if (this.$refs.personaForm) {
                this.$refs.personaForm.resetValidation();
            }
        },

        // ============ Group Selection ============

        isGroupSelected(groupId) {
            return this.form.selectedGroups.includes(groupId);
        },

        toggleGroup(groupId) {
            const idx = this.form.selectedGroups.indexOf(groupId);
            if (idx >= 0) {
                this.form.selectedGroups.splice(idx, 1);
            } else {
                this.form.selectedGroups.push(groupId);
            }
        },

        /**
         * Expand selected group IDs into individual tool objects for the API payload.
         */
        groupIdsToTools(groupIds) {
            const tools = [];
            const seen = new Set();
            for (const gid of groupIds) {
                const group = this.toolGroups.find(g => g.id === gid);
                if (group) {
                    for (const toolName of group.tools) {
                        if (!seen.has(toolName)) {
                            seen.add(toolName);
                            tools.push({ toolName });
                        }
                    }
                }
            }
            return tools;
        },

        /**
         * Reverse-map individual tool objects to group IDs.
         * A group is selected if ANY of its tools are present (for backwards compatibility).
         */
        toolsToGroupIds(selectedTools) {
            const toolNames = new Set(selectedTools.map(t => t.toolName));
            return this.toolGroups
                .filter(group => group.tools.some(t => toolNames.has(t)))
                .map(g => g.id);
        },

        /**
         * Get the tool groups represented by a persona's selectedTools.
         */
        getGroupsForPersona(persona) {
            if (!persona || !persona.selectedTools) return [];
            const toolNames = new Set(persona.selectedTools.map(t => t.toolName));
            return this.toolGroups.filter(group => group.tools.some(t => toolNames.has(t)));
        },

        // ============ Output Fields ============

        addOutputField() {
            if (this.form.outputFields.length < 50) {
                this.form.outputFields.push({ fieldName: '', fieldType: 'text', fieldDescription: '' });
            }
        },

        removeOutputField(index) {
            this.form.outputFields.splice(index, 1);
        },

        isDuplicateFieldName(name, currentIndex) {
            if (!name || !name.trim()) return false;
            const trimmed = name.trim();
            return this.form.outputFields.some((f, i) => i !== currentIndex && f.fieldName.trim() === trimmed);
        },

        // ============ CRUD Operations ============

        async savePersona() {
            if (!this.isFormValid || this.form.selectedGroups.length === 0) return;

            this.saving = true;
            try {
                const payload = {
                    personaName: this.form.personaName.trim(),
                    description: this.form.description?.trim() || '',
                    userPrompt: this.form.userPrompt.trim(),
                    llmModel: this.form.llmModel || null,
                    outputMode: this.form.outputMode,
                    downloadFormat: this.form.downloadFormat || null,
                    selectedTools: this.groupIdsToTools(this.form.selectedGroups),
                    outputFields: this.form.outputFields
                        .filter(f => f.fieldName && f.fieldName.trim())
                        .map(f => ({
                            fieldName: f.fieldName.trim(),
                            fieldType: f.fieldType || 'text',
                            fieldDescription: (f.fieldDescription || '').trim()
                        }))
                };

                let response;
                if (this.editMode && this.editingPersonaId) {
                    response = await klcService.updatePersona(this.projectName, this.projectVersion, this.editingPersonaId, payload);
                } else {
                    response = await klcService.createPersona(this.projectName, this.projectVersion, payload);
                }

                if (response.success) {
                    this.showSnackbar(this.editMode ? 'Persona updated successfully' : 'Persona created successfully', 'success');
                    this.cancelForm();
                    await this.loadPersonas();
                } else {
                    const errMsg = response.error?.message || response.error?.error || 'Failed to save persona';
                    this.showSnackbar(errMsg, 'error');
                }
            } catch (err) {
                console.error('[Personas] Error saving persona:', err);
                this.showSnackbar('An unexpected error occurred', 'error');
            } finally {
                this.saving = false;
            }
        },

        confirmDelete(persona) {
            this.personaToDelete = persona;
            this.deleteDialog = true;
        },

        async deletePersona() {
            if (!this.personaToDelete) return;

            this.deleting = true;
            try {
                const response = await klcService.deletePersona(this.projectName, this.projectVersion, this.personaToDelete.personaId);
                if (response.success) {
                    this.showSnackbar('Persona deleted', 'success');
                    this.deleteDialog = false;
                    this.personaToDelete = null;
                    await this.loadPersonas();
                } else {
                    this.showSnackbar('Failed to delete persona', 'error');
                }
            } catch (err) {
                console.error('[Personas] Error deleting persona:', err);
                this.showSnackbar('An unexpected error occurred', 'error');
            } finally {
                this.deleting = false;
            }
        },

        // ============ Prompt Generation ============

        openGeneratePromptDialog() {
            this.promptAction = this.form.userPrompt && this.form.userPrompt.trim() ? 'refine' : 'new';
            this.generationMode = 'simple';
            this.generateContext = '';
            this.generateError = '';
            this.generatePromptDialog = true;
        },

        closeGeneratePromptDialog() {
            this.generatePromptDialog = false;
            this.promptAction = 'new';
            this.generationMode = 'simple';
            this.generateContext = '';
            this.generateError = '';
        },

        async executeGeneratePrompt() {
            if (!this.projectName || !this.projectVersion) {
                this.generateError = 'Project information is missing';
                return;
            }

            this.generatingPrompt = true;
            this.generateError = '';

            try {
                // Build context object
                const context = {
                    personaName: this.form.personaName || 'Unnamed Persona',
                    description: this.form.description || '',
                    outputMode: this.form.outputMode,
                    downloadFormat: this.form.downloadFormat,
                    selectedToolGroups: this.form.selectedGroups.map(gid => {
                        const group = this.toolGroups.find(g => g.id === gid);
                        return group ? { 
                            id: group.id, 
                            name: group.name, 
                            description: group.description 
                        } : null;
                    }).filter(Boolean),
                    customContext: this.generationMode === 'custom' ? this.generateContext : null
                };

                const response = await klcService.generatePersonaPrompt(
                    this.projectName,
                    this.projectVersion,
                    this.generationMode,
                    this.promptAction,
                    this.form.userPrompt || '',
                    context
                );

                if (response.success && response.data?.prompt) {
                    this.form.userPrompt = response.data.prompt;
                    this.showSnackbar('Prompt generated successfully', 'success');
                    this.closeGeneratePromptDialog();
                } else {
                    const errMsg = typeof response.error === 'string' 
                        ? response.error 
                        : response.error?.message || response.error?.error || 'Failed to generate prompt';
                    this.generateError = errMsg;
                }
            } catch (err) {
                console.error('[Personas] Error generating prompt:', err);
                this.generateError = 'An unexpected error occurred';
            } finally {
                this.generatingPrompt = false;
            }
        },

        // ============ Utility ============

        viewPersonaTools(persona) {
            this.selectedPersonaTools = persona;
            this.toolsDialog = true;
        },

        viewGroupTools(group) {
            this.selectedGroupForTools = group;
            this.viewGroupToolsDialog = true;
        },

        viewOutputFields(persona) {
            this.selectedOutputFieldsPersona = persona;
            this.outputFieldsDialog = true;
        },

        getToolIcon(toolName) {
            // Icon mapping from streaming tool execution (same as ChatBox.vue)
            const toolIcons = {
                'get_current_project': 'mdi-folder-open',
                'get_current_data_flow': 'mdi-sitemap',
                'list_data_flows': 'mdi-format-list-bulleted',
                'get_data_flow': 'mdi-download',
                'get_data_flow_description': 'mdi-file-document-outline',
                'search_data_flows': 'mdi-file-search',
                'search_knowledge_base': 'mdi-database-search',
                'search_app_qna': 'mdi-help-circle-outline',
                'get_execution_results': 'mdi-chart-line',
                'suggest_data_flow_changes': 'mdi-auto-fix',
                'list_data_stores': 'mdi-database',
                'search_data_store': 'mdi-database-search-outline',
                'search_qna_documents': 'mdi-file-search-outline',
                'answer_qna_question': 'mdi-comment-question-outline',
                'search_web': 'mdi-web'
            };
            return toolIcons[toolName] || 'mdi-cog';
        },

        getToolDescription(toolName) {
            // Description mapping from streaming tool execution (from ChatBox.vue toolNames)
            const toolDescriptions = {
                'get_current_project': 'Get current project information',
                'get_current_data_flow': 'Get current data flow details',
                'list_data_flows': 'List all data flows in project',
                'get_data_flow': 'Get specific data flow by name',
                'get_data_flow_description': 'Get AI-generated data flow description',
                'search_data_flows': 'Search data flows semantically',
                'search_knowledge_base': 'Search knowledge base articles',
                'search_app_qna': 'Search application documentation',
                'get_execution_results': 'Get data flow execution results',
                'suggest_data_flow_changes': 'Generate change suggestions for flows',
                'list_data_stores': 'List available data stores',
                'search_data_store': 'Search within a data store',
                'search_qna_documents': 'Search Q&A documents',
                'answer_qna_question': 'Answer questions from documents',
                'search_web': 'Search the internet for current information'
            };
            return toolDescriptions[toolName] || 'Tool function';
        },

        formatToolName(toolName) {
            // Convert camelCase or snake_case to readable format
            // e.g., "getProjectContext" -> "Get Project Context"
            // e.g., "list_all_nodes" -> "List All Nodes"
            return toolName
                .replace(/([A-Z])/g, ' $1') // Add space before capital letters
                .replace(/_/g, ' ') // Replace underscores with spaces
                .trim()
                .split(' ')
                .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                .join(' ');
        },

        getToolCapabilities(group) {
            if (!group) return [];
            
            // Map tool groups to their high-level capabilities
            const capabilitiesMap = {
                'default_tools': [
                    { title: 'Access Project Context', description: 'Get information about the current project, version, and configuration' },
                    { title: 'Navigate Data Flows', description: 'List, search, and retrieve data flow definitions and metadata' },
                    { title: 'Understand Flow Structure', description: 'Get AI-generated descriptions of data flow logic and purpose' }
                ],
                'search_knowledge_base': [
                    { title: 'Search Documentation', description: 'Find relevant information in project documentation, nodes, and features' },
                    { title: 'Access User Stories', description: 'Retrieve user stories and requirements from the knowledge base' }
                ],
                'documents': [
                    { title: 'Browse Data Stores', description: 'List all available data stores and their contents' },
                    { title: 'Search by Metadata', description: 'Find documents using semantic search on descriptions and custom attributes' },
                    { title: 'Search Document Content', description: 'Find specific passages within documents using semantic chunk search' },
                    { title: 'Q&A with Documents', description: 'Ask questions and get AI-powered answers from document content using RAG' }
                ],
                'search_app_qna': [
                    { title: 'Search Help Content', description: 'Find answers to how-to questions about the application' },
                    { title: 'Access Application Docs', description: 'Retrieve application documentation and usage guides' }
                ],
                'search_web': [
                    { title: 'Web Search', description: 'Search the internet for current information, news, and external documentation' },
                    { title: 'Access Real-time Data', description: 'Get latest updates, releases, and public information from the web' },
                    { title: 'External Documentation', description: 'Find technical references, API docs, and library information' }
                ]
            };
            
            return capabilitiesMap[group.id] || [
                { title: group.name, description: group.description || 'Provides specialized capabilities for the agent' }
            ];
        },

        isTabular(outputMode) {
            return outputMode === 'tabular';
        },

        formatDate(dateStr) {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        },

        showSnackbar(text, color = 'success') {
            this.snackbar = { show: true, text, color };
        },
        
        getModelDisplayName(modelId) {
            if (!modelId) return '';
            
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
        }
    }
};
</script>

<style lang="scss" scoped>
.personas-container {
    overflow-y: auto;
    flex: 1 1 auto;
    max-height: calc(100vh - 230px);
    padding-top: 20px !important;
}

// ── Section cards ──
.section-card {
    border-radius: 8px;
    overflow: hidden;
}

.section-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
}

.section-header-identity { background: linear-gradient(135deg, rgba(33,150,243,0.08) 0%, rgba(33,150,243,0.03) 100%); border-bottom: 1px solid rgba(33,150,243,0.15); }
.section-header-prompt   { background: linear-gradient(135deg, rgba(76,175,80,0.08) 0%, rgba(76,175,80,0.03) 100%);   border-bottom: 1px solid rgba(76,175,80,0.15); }
.section-header-tools    { background: linear-gradient(135deg, rgba(0,150,136,0.08) 0%, rgba(0,150,136,0.03) 100%);    border-bottom: 1px solid rgba(0,150,136,0.15); }
.section-header-schema   { background: linear-gradient(135deg, rgba(103,58,183,0.08) 0%, rgba(103,58,183,0.03) 100%);  border-bottom: 1px solid rgba(103,58,183,0.15); }

.section-icon-badge {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.badge-identity { background: #2196F3; }
.badge-prompt   { background: #4CAF50; }
.badge-tools    { background: #009688; }
.badge-schema   { background: #673AB7; }

.v-theme--dark {
    .section-header-identity { background: linear-gradient(135deg, rgba(33,150,243,0.12) 0%, rgba(33,150,243,0.04) 100%); border-bottom-color: rgba(33,150,243,0.2); }
    .section-header-prompt   { background: linear-gradient(135deg, rgba(76,175,80,0.12) 0%, rgba(76,175,80,0.04) 100%);   border-bottom-color: rgba(76,175,80,0.2); }
    .section-header-tools    { background: linear-gradient(135deg, rgba(0,150,136,0.12) 0%, rgba(0,150,136,0.04) 100%);    border-bottom-color: rgba(0,150,136,0.2); }
    .section-header-schema   { background: linear-gradient(135deg, rgba(103,58,183,0.12) 0%, rgba(103,58,183,0.04) 100%);  border-bottom-color: rgba(103,58,183,0.2); }
}

// ── Schema field rows ──
.schema-field-row {
    display: flex;
    align-items: flex-start;
    gap: 6px;
}

.schema-field-name { flex: 2; min-width: 0; }
.schema-field-type { flex: 1; max-width: 110px; min-width: 90px; }
.schema-field-desc { flex: 2; min-width: 0; }

// ── Tool cards ──
.border-sm {
    border: 1px solid rgba(0, 0, 0, 0.12);
}

.tool-border-light {
    border-color: rgba(0, 0, 0, 0.08) !important;
}

.v-theme--dark .tool-border-light {
    border-color: rgba(255, 255, 255, 0.08) !important;
}

/* Enable text wrapping in table cells */
.personas-table :deep(td) {
    white-space: normal !important;
    word-wrap: break-word !important;
    overflow-wrap: break-word !important;
    max-width: 300px;
}

.personas-table :deep(th) {
    white-space: normal !important;
}

.tool-checkbox {
    margin-right: 4px;
    width: 36px !important;
    max-width: 36px !important;
    min-width: 36px !important;
}

.tool-checkbox :deep(.v-selection-control) {
    min-height: unset;
    width: 28px !important;
}

.tool-checkbox :deep(.v-selection-control__wrapper) {
    width: 28px !important;
    height: 28px !important;
}

.tool-checkbox :deep(.v-selection-control__input) {
    width: 28px !important;
    height: 28px !important;
}

.tool-checkbox :deep(.v-label) {
    display: none !important;
}

.tool-card {
    cursor: pointer;
    transition: all 0.15s ease;

    &:hover {
        transform: translateY(-1px);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    }
}

.tool-card-selected {
    background-color: rgba(0, 150, 136, 0.05);
    border-color: rgba(0, 150, 136, 0.3) !important;
}

.v-theme--dark .tool-card-selected {
    background-color: rgba(0, 150, 136, 0.1);
    border-color: rgba(0, 150, 136, 0.4) !important;
}
</style>
