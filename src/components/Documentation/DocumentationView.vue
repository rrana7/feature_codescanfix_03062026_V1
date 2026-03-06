<template>
    <v-container fluid class="documentation-container">
        <v-row>
            <v-col cols="12">
                <div class="pa-6 content-wrapper">
                    <!-- Loading State -->
                    <div v-if="isLoadingKnowledgeBase" class="text-center py-12" style="min-height: 500px; display: flex; flex-direction: column; align-items: center; justify-content: center;">
                        <v-progress-circular
                            indeterminate
                            :size="80"
                            :width="8"
                            color="primary"
                            class="mb-4"
                        ></v-progress-circular>
                        <h3 class="text-h6 text-grey">Loading Knowledge Base...</h3>
                    </div>
                    
                    <!-- No Knowledge Base State -->
                    <div v-else-if="!hasAnyKnowledgeBase && !isGenerating && !isGeneratingUserStories && !isGeneratingLineage">
                        <!-- Info Alert when no project selected -->
                        <v-alert v-if="!projectName" type="info" class="mb-4">
                            <v-icon class="mr-2">mdi-information</v-icon>
                            Please select a project to generate knowledge base.
                        </v-alert>
                        
                        <!-- Centered Generate Knowledge Base -->
                        <div v-else class="d-flex flex-column align-center justify-center" style="min-height: 500px;">
                            <v-icon size="100" color="grey-lighten-1" class="mb-6">mdi-book-open-variant</v-icon>
                            <h3 class="text-h5 text-grey mb-3">No Knowledge Base Available</h3>
                            <p class="text-body-1 text-grey mb-6">Generate comprehensive project documentation, requirements, and lineage</p>
                            <v-btn
                                color="primary"
                                size="large"
                                @click="generateAllKnowledgeBase"
                                variant="flat"
                            >
                                <v-icon class="mr-2">mdi-lightning-bolt</v-icon>
                                Generate Knowledge Base
                            </v-btn>
                        </div>
                    </div>
                    
                    <!-- Knowledge Base Exists or Generating -->
                    <div v-else-if="!isLoadingKnowledgeBase">
                    <div class="sticky-header">
                        <div class="d-flex align-center mb-4">
                            <!-- Sub-tabs -->
                            <v-tabs v-model="activeTab">
                                <v-tab value="documentation">
                                    <v-icon class="mr-2">mdi-file-document-outline</v-icon>
                                    Overview
                                </v-tab>
                                <v-tab value="user-stories">
                                    <v-icon class="mr-2">mdi-format-list-checks</v-icon>
                                    Requirements
                                </v-tab>
                                <v-tab value="lineage">
                                    <v-icon class="mr-2">mdi-database-outline</v-icon>
                                    Lineage
                                </v-tab>
                            </v-tabs>
                            <v-spacer></v-spacer>
                            <!-- Documentation Tab Buttons -->
                            <v-btn
                                v-if="!isGenerating && !isGeneratingUserStories && !isGeneratingLineage && activeTab === 'documentation'"
                                color="primary"
                                :disabled="!projectName"
                                @click="generateAllKnowledgeBase"
                                icon
                                size="small"
                                class="mr-2"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-lightning-bolt</v-icon>
                                <v-tooltip activator="parent" location="top">Regenerate Entire Knowledge Base</v-tooltip>
                            </v-btn>
                            <v-btn
                                v-if="!isGenerating && activeTab === 'documentation'"
                                color="primary"
                                :disabled="!projectName"
                                @click="generateDocumentation"
                                icon
                                size="small"
                                class="mr-2"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-refresh</v-icon>
                                <v-tooltip activator="parent" location="top">{{ hasDocumentation ? 'Regenerate Overview' : 'Generate Overview' }}</v-tooltip>
                            </v-btn>
                            <v-btn
                                v-if="hasDocumentation && !isGenerating && activeTab === 'documentation'"
                                color="primary"
                                @click="downloadDocumentation"
                                icon
                                size="small"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-download</v-icon>
                                <v-tooltip activator="parent" location="top">Download PDF</v-tooltip>
                            </v-btn>
                            <!-- User Stories Tab Buttons -->
                            <v-btn
                                v-if="!isGenerating && !isGeneratingUserStories && !isGeneratingLineage && activeTab === 'user-stories'"
                                color="primary"
                                :disabled="!projectName"
                                @click="generateAllKnowledgeBase"
                                icon
                                size="small"
                                class="mr-2"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-lightning-bolt</v-icon>
                                <v-tooltip activator="parent" location="top">Regenerate Entire Knowledge Base</v-tooltip>
                            </v-btn>
                            <v-btn
                                v-if="!isGeneratingUserStories && activeTab === 'user-stories'"
                                color="primary"
                                :disabled="!projectName"
                                @click="generateUserStories"
                                icon
                                size="small"
                                class="mr-2"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-refresh</v-icon>
                                <v-tooltip activator="parent" location="top">{{ hasUserStories ? 'Regenerate Requirements' : 'Generate Requirements' }}</v-tooltip>
                            </v-btn>
                            <v-btn
                                v-if="hasUserStories && !isGeneratingUserStories && activeTab === 'user-stories'"
                                color="primary"
                                @click="downloadUserStories"
                                icon
                                size="small"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-download</v-icon>
                                <v-tooltip activator="parent" location="top">Download PDF</v-tooltip>
                            </v-btn>
                            <!-- Lineage Tab Buttons -->
                            <v-btn
                                v-if="!isGenerating && !isGeneratingUserStories && !isGeneratingLineage && activeTab === 'lineage'"
                                color="primary"
                                :disabled="!projectName"
                                @click="generateAllKnowledgeBase"
                                icon
                                size="small"
                                class="mr-2"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-lightning-bolt</v-icon>
                                <v-tooltip activator="parent" location="top">Regenerate Entire Knowledge Base</v-tooltip>
                            </v-btn>
                            <v-btn
                                v-if="!isGeneratingLineage && activeTab === 'lineage'"
                                color="primary"
                                :disabled="!projectName"
                                @click="generateLineage"
                                icon
                                size="small"
                                class="mr-2"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-refresh</v-icon>
                                <v-tooltip activator="parent" location="top">{{ hasLineage ? 'Regenerate Lineage' : 'Generate Lineage' }}</v-tooltip>
                            </v-btn>
                            <v-btn
                                v-if="hasLineage && !isGeneratingLineage && activeTab === 'lineage'"
                                color="primary"
                                @click="downloadAllLineageSVGs"
                                icon
                                size="small"
                                variant="flat"
                                border
                            >
                                <v-icon size="large">mdi-download</v-icon>
                                <v-tooltip activator="parent" location="top">Download All Lineage</v-tooltip>
                            </v-btn>
                        </div>
                    </div>

                    <v-window v-model="activeTab">
                        <!-- Documentation Tab -->
                        <v-window-item value="documentation">
                            <div>
                        <!-- Info Alert when no project selected -->
                        <v-alert v-if="!projectName" type="info" class="mb-4">
                            <v-icon class="mr-2">mdi-information</v-icon>
                            Please select a project to view documentation.
                        </v-alert>

                        <!-- Generation Progress -->
                        <div v-if="isGenerating" class="text-center py-12">
                            <v-progress-circular
                                indeterminate
                                :size="120"
                                :width="12"
                                color="primary"
                                class="mb-4"
                            >
                            </v-progress-circular>
                            <h3 class="text-h5 mb-2">Generating Project Documentation...</h3>
                            <p class="text-body-1" v-if="jobStatus">
                                Status: {{ toSentenceCase(jobStatus.status) }}<br>
                                Processing: {{ jobStatus.totalDataFlows || 0 }} {{ jobStatus.totalDataFlows === 1 ? 'dataflow' : 'dataflows' }}
                            </p>
                            <p class="text-caption mt-2 text-grey">You can navigate away - generation continues in the background</p>
                        </div>

                        <!-- Documentation Display -->
                        <div v-if="hasDocumentation && !isGenerating && documentation">
                            <v-alert v-if="showSuccessAlert" color="accent2" class="mb-4" :class="{ 'slide-out': isAlertSliding }">
                                Documentation loaded successfully!
                                <span v-if="documentation.lastGenerated" class="ml-2">
                                    (Last generated: {{ formatDate(documentation.lastGenerated) }})
                                </span>
                            </v-alert>

                            <!-- Project Summary -->
                            <v-card variant="outlined" class="mb-4">
                                <v-card-title class="bg-accent2">
                                    <v-icon class="mr-2">mdi-information-outline</v-icon>
                                    Project: {{ documentation.projectName }}
                                </v-card-title>
                                <v-card-text class="pa-4">
                                    <div class="project-summary text-body-1" style="white-space: pre-wrap; line-height: 2.2;">
                                        {{ documentation.projectSummary || 'No summary available.' }}
                                    </div>
                                </v-card-text>
                            </v-card>

                            <!-- Key Observations -->
                            <v-card variant="outlined" class="mb-4" v-if="documentation.keyObservations">
                                <v-card-title class="bg-accent2">
                                    <v-icon class="mr-2">mdi-magnify</v-icon>
                                    Key Observations
                                </v-card-title>
                                <v-card-text class="pa-4">
                                    <div class="key-observations text-body-1" style="white-space: pre-wrap; line-height: 2.2;">
                                        {{ documentation.keyObservations }}
                                    </div>
                                </v-card-text>
                            </v-card>

                            <!-- Dataflows Documentation -->
                            <v-card variant="outlined" v-if="documentation.dataFlowDocumentation && documentation.dataFlowDocumentation.length > 0">
                                <v-card-title class="bg-accent2">
                                    <div class="d-flex align-center w-100">
                                        <v-icon class="mr-2">mdi-sitemap</v-icon>
                                        <span>Dataflows ({{ documentation.dataFlowDocumentation.length }})</span>
                                        <v-spacer></v-spacer>
                                        <v-btn
                                            size="small"
                                            variant="text"
                                            @click="expandAllDataflows"
                                            class="mr-2"
                                        >
                                            <v-icon size="small" class="mr-1">mdi-unfold-more-horizontal</v-icon>
                                            Expand All
                                        </v-btn>
                                        <v-btn
                                            size="small"
                                            variant="text"
                                            @click="collapseAllDataflows"
                                        >
                                            <v-icon size="small" class="mr-1">mdi-unfold-less-horizontal</v-icon>
                                            Collapse All
                                        </v-btn>
                                    </div>
                                </v-card-title>
                                <v-card-text class="pa-2">
                                    <v-expansion-panels multiple v-model="expandedPanels" flat>
                                        <v-expansion-panel v-for="(flow, flowIndex) in documentation.dataFlowDocumentation" :key="flowIndex" :value="flowIndex">
                                            <v-expansion-panel-title>
                                                <div class="d-flex align-center w-100">
                                                    <strong class="text-h6 font-weight-bold">{{ flow.flowName }}</strong>
                                                    <v-spacer></v-spacer>
                                                    <v-chip size="small" color="accent4" class="mr-2">
                                                        {{ flow.nodes?.length || 0 }} nodes
                                                    </v-chip>
                                                </div>
                                            </v-expansion-panel-title>
                                            <v-expansion-panel-text>
                                                <div>
                                                    <!-- Flow Description -->
                                                    <div class="mb-4">
                                                        <h4 class="text-h6 mb-3">
                                                            Flow Description
                                                        </h4>
                                                        <p class="text-body-1" style="white-space: pre-wrap; line-height: 1.8;">
                                                            {{ flow.flowDescription || 'No description available.' }}
                                                        </p>
                                                    </div>
                                                    <v-data-table
                                                        v-if="flow.nodes && flow.nodes.length > 0"
                                                        :headers="nodeTableHeaders"
                                                        :items="flow.nodes"
                                                        :items-per-page="-1"
                                                        hide-default-footer
                                                        density="comfortable"
                                                    >
                                                        <template v-slot:item.name="{ item }">
                                                            <div class="d-flex align-center">
                                                                <v-icon class="mr-2" size="large">{{ getNodeIcon(item.type) }}</v-icon>
                                                                <span>{{ item.alias || item.name || item.id }}</span>
                                                            </div>
                                                        </template>
                                                        <template v-slot:item.description="{ item }">
                                                            <span style="white-space: pre-wrap;">{{ item.description || 'No description available.' }}</span>
                                                        </template>
                                                        <template v-slot:item.logicOverview="{ item }">
                                                            <span style="white-space: pre-wrap;">{{ item.logicOverview || '-' }}</span>
                                                        </template>
                                                    </v-data-table>
                                                    <p v-else class="text-grey">No nodes found in this flow.</p>
                                                </div>
                                            </v-expansion-panel-text>
                                        </v-expansion-panel>
                                    </v-expansion-panels>
                                </v-card-text>
                            </v-card>
                        </div>

                        <!-- Error State -->
                        <v-alert v-if="errorMessage" type="error" class="mt-4" closable @click:close="errorMessage = ''">
                            {{ errorMessage }}
                        </v-alert>
                            </div>
                        </v-window-item>

                        <!-- User Stories & Acceptance Tab -->
                        <v-window-item value="user-stories">
                            <div>
                                <!-- Info Alert when no project selected -->
                                <v-alert v-if="!projectName" type="info" class="mb-4">
                                    <v-icon class="mr-2">mdi-information</v-icon>
                                    Please select a project to view user stories.
                                </v-alert>

                                <!-- Generation Progress -->
                                <div v-if="isGeneratingUserStories" class="text-center py-12">
                                    <v-progress-circular
                                        indeterminate
                                        :size="120"
                                        :width="12"
                                        color="primary"
                                        class="mb-4"
                                    >
                                    </v-progress-circular>
                                    <h3 class="text-h5 mb-2">Generating Requirements...</h3>
                                    <p class="text-body-1" v-if="userStoriesJobStatus">
                                        Status: {{ toSentenceCase(userStoriesJobStatus.status) }}<br>
                                        Processing: {{ userStoriesJobStatus.totalDataFlows || 0 }} {{ userStoriesJobStatus.totalDataFlows === 1 ? 'dataflow' : 'dataflows' }}
                                    </p>
                                    <p class="text-caption mt-2 text-grey">You can navigate away - generation continues in the background</p>
                                </div>

                                <!-- User Stories Display -->
                                <div v-if="hasUserStories && !isGeneratingUserStories && userStories">
                                    <v-alert v-if="showUserStoriesSuccessAlert" color="accent2" class="mb-4" :class="{ 'slide-out': isUserStoriesAlertSliding }">
                                        Requirements loaded successfully!
                                        <span v-if="userStories.lastGenerated" class="ml-2">
                                            (Last generated: {{ formatDate(userStories.lastGenerated) }})
                                        </span>
                                    </v-alert>

                                    <!-- Data Flows with Features & User Stories -->
                                    <v-card variant="outlined" v-if="userStories.dataFlows && userStories.dataFlows.length > 0">
                                        <v-card-title class="bg-accent2">
                                            <div class="d-flex align-center w-100">
                                                <v-icon class="mr-2">mdi-format-list-checks</v-icon>
                                                <span>Requirements by Data Flow</span>
                                                <v-spacer></v-spacer>
                                                <v-btn
                                                    size="small"
                                                    variant="text"
                                                    @click="expandAllUserStories"
                                                    class="mr-2"
                                                >
                                                    <v-icon size="small" class="mr-1">mdi-unfold-more-horizontal</v-icon>
                                                    Expand All
                                                </v-btn>
                                                <v-btn
                                                    size="small"
                                                    variant="text"
                                                    @click="collapseAllUserStories"
                                                >
                                                    <v-icon size="small" class="mr-1">mdi-unfold-less-horizontal</v-icon>
                                                    Collapse All
                                                </v-btn>
                                            </div>
                                        </v-card-title>
                                        <v-card-text class="pa-2">
                                            <v-expansion-panels multiple v-model="expandedUserStoriesPanels" flat>
                                                <!-- Data Flow Level -->
                                                <v-expansion-panel v-for="(dataFlow, dataFlowIndex) in userStories.dataFlows" :key="dataFlowIndex" :value="dataFlowIndex">
                                                    <v-expansion-panel-title>
                                                        <div class="d-flex align-center w-100 px-0">
                                                            <v-icon class="mr-2">mdi-sitemap</v-icon>
                                                            <strong class="text-h5 font-weight-bold">{{ dataFlow.dataFlowName }}</strong>
                                                            <v-spacer></v-spacer>
                                                            <v-chip size="small" color="accent4" class="mr-2">
                                                                {{ dataFlow.features?.length || 0 }} features
                                                            </v-chip>
                                                        </div>
                                                    </v-expansion-panel-title>
                                                    <v-expansion-panel-text>
                                                        <div>
                                                            <!-- Features within this Data Flow -->
                                                            <div v-if="dataFlow.features && dataFlow.features.length > 0">
                                                                <v-expansion-panels multiple v-model="expandedFeaturePanels[dataFlowIndex]" flat class="feature-panels">
                                                                    <v-expansion-panel v-for="(feature, featureIndex) in dataFlow.features" :key="featureIndex" :value="featureIndex" class="mb-4">
                                                                        <v-expansion-panel-title>
                                                                            <div class="d-flex align-center w-100">
                                                                                <strong class="text-h6">{{ feature.featureName }}</strong>
                                                                                <v-spacer></v-spacer>
                                                                                <v-chip v-if="dirtyFeatures.has(`${dataFlowIndex}-${featureIndex}`)" size="small" color="warning" class="mr-2">
                                                                                    <v-icon size="small" class="mr-1">mdi-pencil</v-icon>
                                                                                    Unsaved changes
                                                                                </v-chip>
                                                                                <v-btn
                                                                                    v-if="dirtyFeatures.has(`${dataFlowIndex}-${featureIndex}`)"
                                                                                    color="primary"
                                                                                    @click.stop="saveFeatureChanges(dataFlowIndex, featureIndex)"
                                                                                    size="small"
                                                                                    variant="flat"
                                                                                >
                                                                                    <v-icon size="small" class="mr-1">mdi-content-save</v-icon>
                                                                                    Save
                                                                                </v-btn>
                                                                            </div>
                                                                        </v-expansion-panel-title>
                                                                        <v-expansion-panel-text>
                                                                            <!-- Feature Description -->
                                                                            <div v-if="feature.featureDescription" class="mb-3 pa-2" style="background-color: rgba(var(--v-theme-primary), 0.05); border-left: 3px solid rgb(var(--v-theme-primary)); border-radius: 4px;">
                                                                                <p class="text-body-1 mb-0" style="white-space: pre-wrap; line-height: 1.8;">
                                                                                    {{ feature.featureDescription }}
                                                                                </p>
                                                                            </div>
                                                                            
                                                                            <!-- Requirements Table -->
                                                                    <v-data-table
                                                                        v-if="feature.userStories && feature.userStories.length > 0"
                                                                        :headers="[
                                                                            { title: 'STORY ID', key: 'storyId', sortable: false, width: '12%' },
                                                                            { title: 'STORY DETAILS', key: 'storyDetails', sortable: false, width: '28%' },
                                                                            { title: 'ACCEPTANCE CRITERIA', key: 'acceptanceCriteria', sortable: false, width: '30%' },
                                                                            { title: 'TEST CASES', key: 'testCases', sortable: false, width: '30%' }
                                                                        ]"
                                                                        :items="feature.userStories"
                                                                        :items-per-page="-1"
                                                                        hide-default-footer
                                                                        density="comfortable"
                                                                    >
                                                                        <template v-slot:item.storyId="{ item }">
                                                                            <span class="font-weight-bold">{{ item.storyId }}</span>
                                                                        </template>
                                                                        <template v-slot:item.storyDetails="{ item, index }">
                                                                            <v-textarea
                                                                                :model-value="editedStories[dataFlowIndex]?.[featureIndex]?.[index]?.storyDetails || item.storyDetails"
                                                                                @update:model-value="onStoryEdit(dataFlowIndex, featureIndex, index, 'storyDetails', $event)"
                                                                                variant="plain"
                                                                                density="compact"
                                                                                rows="4"
                                                                                auto-grow
                                                                                hide-details
                                                                                class="story-textarea"
                                                                            ></v-textarea>
                                                                        </template>
                                                                        <template v-slot:item.acceptanceCriteria="{ item, index }">
                                                                            <v-textarea
                                                                                :model-value="editedStories[dataFlowIndex]?.[featureIndex]?.[index]?.acceptanceCriteria || item.acceptanceCriteria"
                                                                                @update:model-value="onStoryEdit(dataFlowIndex, featureIndex, index, 'acceptanceCriteria', $event)"
                                                                                variant="plain"
                                                                                density="compact"
                                                                                rows="4"
                                                                                auto-grow
                                                                                hide-details
                                                                                class="story-textarea"
                                                                            ></v-textarea>
                                                                        </template>
                                                                        <template v-slot:item.testCases="{ item, index }">
                                                                            <v-textarea
                                                                                :model-value="editedStories[dataFlowIndex]?.[featureIndex]?.[index]?.testCases || item.testCases"
                                                                                @update:model-value="onStoryEdit(dataFlowIndex, featureIndex, index, 'testCases', $event)"
                                                                                variant="plain"
                                                                                density="compact"
                                                                                rows="4"
                                                                                auto-grow
                                                                                hide-details
                                                                                class="story-textarea"
                                                                            ></v-textarea>
                                                                        </template>
                                                                    </v-data-table>
                                                                        </v-expansion-panel-text>
                                                                    </v-expansion-panel>
                                                                </v-expansion-panels>
                                                            </div>
                                                            
                                                            <!-- No Features Message -->
                                                            <div v-else class="text-center py-4">
                                                                <p class="text-body-1 text-grey">No features available for this data flow.</p>
                                                            </div>
                                                        </div>
                                                    </v-expansion-panel-text>
                                                </v-expansion-panel>
                                            </v-expansion-panels>
                                        </v-card-text>
                                    </v-card>
                                    
                                    <!-- No User Stories Message -->
                                    <div v-else-if="!isGeneratingUserStories && hasUserStories && (!userStories.dataFlows || userStories.dataFlows.length === 0)" class="text-center py-12">
                                        <v-icon size="80" color="grey-lighten-1" class="mb-4">mdi-format-list-checks</v-icon>
                                        <h3 class="text-h5 text-grey mb-2">No Requirements Available</h3>
                                        <p class="text-body-1 text-grey mb-4">The project has no requirements data. Try regenerating.</p>
                                    </div>
                                </div>

                                <!-- Error State -->
                                <v-alert v-if="userStoriesErrorMessage" type="error" class="mt-4" closable @click:close="userStoriesErrorMessage = ''">
                                    {{ userStoriesErrorMessage }}
                                </v-alert>
                            </div>
                        </v-window-item>

                        <!-- Lineage Tab -->
                        <v-window-item value="lineage">
                            <div>
                                <!-- Info Alert when no project selected -->
                                <v-alert v-if="!projectName" type="info" class="mb-4">
                                    <v-icon class="mr-2">mdi-information</v-icon>
                                    Please select a project to view lineage.
                                </v-alert>

                                <!-- Generation Progress -->
                                <div v-if="isGeneratingLineage" class="text-center py-12">
                                    <v-progress-circular
                                        indeterminate
                                        :size="120"
                                        :width="12"
                                        color="primary"
                                        class="mb-4"
                                    >
                                    </v-progress-circular>
                                    <h3 class="text-h5 mb-2">Generating Lineage...</h3>
                                    <p class="text-body-1" v-if="lineageJobStatus">
                                        Status: {{ toSentenceCase(lineageJobStatus.status) }}<br>
                                        Processing: {{ lineageJobStatus.totalDataFlows || 0 }} {{ lineageJobStatus.totalDataFlows === 1 ? 'dataflow' : 'dataflows' }}
                                    </p>
                                    <p class="text-caption mt-2 text-grey">You can navigate away - generation continues in the background</p>
                                </div>

                                <!-- Lineage Display -->
                                <div v-if="!isGeneratingLineage && hasLineage">
                                    <!-- Success Alert -->
                                    <v-alert v-if="showLineageSuccessAlert" color="accent2" class="mb-4" :class="{ 'slide-out': isLineageAlertSliding }">
                                        Lineage generated successfully!
                                        <span v-if="this.lastLineageGenerated " class="ml-2">
                                            (Last generated: {{ formatDate(this.lastLineageGenerated ) }})
                                        </span>
                                    </v-alert>

                                    <!-- Lineage Card -->
                                    <v-card variant="outlined" v-if="lineageData && lineageData.length > 0">
                                        <v-card-title class="bg-accent2">
                                            <div class="d-flex align-center w-100">
                                                <v-icon class="mr-2">mdi-database-outline</v-icon>
                                                <span>Dataflow Lineage ({{ lineageData.length }})</span>
                                                <v-spacer></v-spacer>
                                                <v-btn
                                                    size="small"
                                                    variant="text"
                                                    @click="expandAllLineage"
                                                    class="mr-2"
                                                >
                                                    <v-icon size="small" class="mr-1">mdi-unfold-more-horizontal</v-icon>
                                                    Expand All
                                                </v-btn>
                                                <v-btn
                                                    size="small"
                                                    variant="text"
                                                    @click="collapseAllLineage"
                                                >
                                                    <v-icon size="small" class="mr-1">mdi-unfold-less-horizontal</v-icon>
                                                    Collapse All
                                                </v-btn>
                                            </div>
                                        </v-card-title>
                                        <v-card-text class="pa-2">
                                            <v-expansion-panels v-model="expandedLineagePanels" multiple flat>
                                                <v-expansion-panel
                                                    v-for="(flow, index) in lineageData"
                                                    :key="index"
                                                    :value="index"
                                                >
                                                    <v-expansion-panel-title>
                                                        <div class="d-flex align-center w-100">
                                                            <strong class="text-h6 font-weight-bold">{{ flow.flowName }}</strong>
                                                            <v-spacer></v-spacer>
                                                            <v-btn
                                                                size="small"
                                                                variant="flat"
                                                                color="primary"
                                                                border
                                                                @click.stop="downloadIndividualLineageSVG(index, flow.flowName)"
                                                                class="mr-2"
                                                            >
                                                                <v-icon size="small" class="mr-1">mdi-download</v-icon>
                                                                Download Lineage
                                                            </v-btn>
                                                        </div>
                                                    </v-expansion-panel-title>
                                                    <v-expansion-panel-text>
                                                        <div>
                                                            <!-- Mermaid Diagram -->
                                                            <div class="mermaid-container-wrapper">
                                                                <!-- Loading Overlay -->
                                                                <div v-if="!diagramsReady[index]" class="diagram-loading-overlay">
                                                                    <v-progress-circular
                                                                        indeterminate
                                                                        :size="60"
                                                                        :width="6"
                                                                        color="primary"
                                                                    ></v-progress-circular>
                                                                    <p class="text-body-2 mt-3 text-grey">Rendering diagram...</p>
                                                                </div>
                                                                
                                                                <div v-show="diagramsReady[index]">
                                                                    <div class="mermaid-controls">
                                                                        <v-btn-group density="compact" variant="outlined">
                                                                            <v-btn size="small" @click="zoomIn(index)" icon>
                                                                                <v-icon>mdi-plus</v-icon>
                                                                                <v-tooltip activator="parent" location="bottom">Zoom In</v-tooltip>
                                                                            </v-btn>
                                                                            <v-btn size="small" @click="zoomOut(index)" icon>
                                                                                <v-icon>mdi-minus</v-icon>
                                                                                <v-tooltip activator="parent" location="bottom">Zoom Out</v-tooltip>
                                                                            </v-btn>
                                                                            <v-btn size="small" @click="resetZoom(index)">
                                                                                Reset
                                                                                <v-tooltip activator="parent" location="bottom">Reset to 100%</v-tooltip>
                                                                            </v-btn>
                                                                            <v-btn size="small" @click="openFullscreen(index, flow.flowName)" icon>
                                                                                <v-icon>mdi-fullscreen</v-icon>
                                                                                <v-tooltip activator="parent" location="bottom">Fullscreen</v-tooltip>
                                                                            </v-btn>
                                                                        </v-btn-group>
                                                                    </div>
                                                                    <div 
                                                                        class="mermaid-container"
                                                                        @mousedown="startPan($event, index)"
                                                                        @wheel="handleWheel($event, index)"
                                                                        :style="{ cursor: diagramTransforms[index]?.isPanning ? 'grabbing' : 'grab' }"
                                                                    >
                                                                        <div 
                                                                            :id="'mermaid-' + index"
                                                                            class="mermaid-diagram"
                                                                            :style="getDiagramTransform(index)"
                                                                        ></div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </v-expansion-panel-text>
                                                </v-expansion-panel>
                                            </v-expansion-panels>
                                        </v-card-text>
                                    </v-card>
                                </div>

                                <!-- Empty State -->
                                <div v-if="!isGeneratingLineage && !hasLineage && projectName" class="text-center py-12">
                                    <v-icon size="80" color="grey-lighten-1" class="mb-4">mdi-database-outline</v-icon>
                                    <h3 class="text-h5 text-grey mb-2">No Lineage Data</h3>
                                    <p class="text-body-1 text-grey mb-4">Generate lineage to visualize attribute-level data flow.</p>
                                </div>

                                <!-- Fullscreen Dialog -->
                                <v-dialog v-model="fullscreenDialog" fullscreen transition="dialog-bottom-transition">
                                    <v-card>
                                        <v-toolbar color="primary" dark>
                                            <v-toolbar-title class="text-h6 font-weight-bold">{{ fullscreenFlowName }}</v-toolbar-title>
                                            <v-spacer></v-spacer>
                                            <v-btn icon @click="closeFullscreen">
                                                <v-icon>mdi-close</v-icon>
                                            </v-btn>
                                        </v-toolbar>
                                        <v-card-text class="pa-0 fullscreen-content">
                                            <div v-if="fullscreenIndex !== null" class="mermaid-container-wrapper fullscreen-wrapper">
                                                <div class="mermaid-controls">
                                                    <v-btn-group density="compact" variant="outlined">
                                                        <v-btn size="small" @click="zoomIn(fullscreenIndex)" icon>
                                                            <v-icon>mdi-plus</v-icon>
                                                            <v-tooltip activator="parent" location="bottom">Zoom In</v-tooltip>
                                                        </v-btn>
                                                        <v-btn size="small" @click="zoomOut(fullscreenIndex)" icon>
                                                            <v-icon>mdi-minus</v-icon>
                                                            <v-tooltip activator="parent" location="bottom">Zoom Out</v-tooltip>
                                                        </v-btn>
                                                        <v-btn size="small" @click="resetZoom(fullscreenIndex)">
                                                            Reset
                                                            <v-tooltip activator="parent" location="bottom">Reset to 100%</v-tooltip>
                                                        </v-btn>
                                                    </v-btn-group>
                                                </div>
                                                <div 
                                                    class="mermaid-container fullscreen-container"
                                                    @mousedown="startPan($event, fullscreenIndex)"
                                                    @wheel="handleWheel($event, fullscreenIndex)"
                                                    :style="{ cursor: diagramTransforms[fullscreenIndex]?.isPanning ? 'grabbing' : 'grab' }"
                                                >
                                                    <div 
                                                        :id="'mermaid-fullscreen-' + fullscreenIndex"
                                                        class="mermaid-diagram"
                                                        :style="getDiagramTransform(fullscreenIndex)"
                                                    ></div>
                                                </div>
                                            </div>
                                        </v-card-text>
                                    </v-card>
                                </v-dialog>

                                <!-- Error State -->
                                <v-alert v-if="lineageErrorMessage" type="error" class="mt-4" closable @click:close="lineageErrorMessage = ''">

                                    {{ lineageErrorMessage }}
                                </v-alert>
                            </div>
                        </v-window-item>
                    </v-window>
                    </div>
                </div>
            </v-col>
        </v-row>
    </v-container>
</template>

<script>
import klcService from '@/klcService';
import mermaid from 'mermaid';

export default {
    name: 'DocumentationView',
    data() {
        return {
            activeTab: 'documentation',
            hasDocumentation: false,
            documentation: null,
            errorMessage: '',
            showSuccessAlert: false,
            isAlertSliding: false,
            expandedPanels: [],
            nodeTableHeaders: [
                { title: 'NODE NAME', key: 'name', sortable: true, width: '20%' },
                { title: 'DESCRIPTION', key: 'description', sortable: false, width: '40%' },
                { title: 'LOGIC OVERVIEW', key: 'logicOverview', sortable: false, width: '40%' }
            ],
            // User Stories state
            hasUserStories: false,
            userStories: null,
            editedStories: {},
            dirtyFeatures: new Set(),
            userStoriesErrorMessage: '',
            showUserStoriesSuccessAlert: false,
            isUserStoriesAlertSliding: false,
            expandedUserStoriesPanels: [],
            expandedFeaturePanels: {},
            visitedTabs: {},
            // Lineage state
            hasLineage: false,
            lineageData: null,
            lineageErrorMessage: '',
            showLineageSuccessAlert: false,
            isLineageAlertSliding: false,
            expandedLineagePanels: [],
            // Pan/zoom state for each diagram
            diagramTransforms: {},
            diagramsReady: {}, // Track which diagrams are positioned and ready to display
            // Fullscreen state
            fullscreenDialog: false,
            fullscreenIndex: null,
            fullscreenFlowName: '',
            // Loading state
            isLoadingKnowledgeBase: false
        };
    },
    computed: {
        projectName() {
            return this.$store.state.projectName;
        },
        projectVersion() {
            return this.$store.state.projectVersion;
        },
        projectType() {
            return this.$store.state.projectType;
        },
        documentationGeneration() {
            return this.$store.state.documentationGeneration;
        },
        isGenerating() {
            return this.documentationGeneration.isGenerating &&
                   this.documentationGeneration.projectName === this.projectName &&
                   this.documentationGeneration.projectVersion === this.projectVersion;
        },
        currentJobId() {
            return this.documentationGeneration.jobId;
        },
        jobStatus() {
            return this.documentationGeneration.jobStatus;
        },
        userStoriesGeneration() {
            return this.$store.state.userStoriesGeneration;
        },
        isGeneratingUserStories() {
            return this.userStoriesGeneration.isGenerating &&
                   this.userStoriesGeneration.projectName === this.projectName &&
                   this.userStoriesGeneration.projectVersion === this.projectVersion;
        },
        userStoriesJobStatus() {
            return this.userStoriesGeneration.jobStatus;
        },
        lineageGeneration() {
            return this.$store.state.lineageGeneration;
        },
        isGeneratingLineage() {
            return this.lineageGeneration.isGenerating &&
                   this.lineageGeneration.projectName === this.projectName &&
                   this.lineageGeneration.projectVersion === this.projectVersion;
        },
        lineageJobStatus() {
            return this.lineageGeneration.jobStatus;
        },
        currentTheme() {
            return this.$vuetify.theme.global.name;
        },
        hasAnyKnowledgeBase() {
            return this.hasDocumentation || this.hasUserStories || this.hasLineage;
        }
    },
    methods: {
        async loadDocumentation(showAlert = true) {
            if (!this.projectName || !this.projectVersion) {
                this.hasDocumentation = false;
                return;
            }

            // Show success alert BEFORE loading if requested
            if (showAlert) {
                this.showSuccessAlert = true;
                this.isAlertSliding = false;
                this.visitedTabs.documentation = false;
                // Start timer if already on documentation tab
                if (this.activeTab === 'documentation') {
                    this.startAlertTimer('documentation');
                }
            }

            try {
                const result = await klcService.getProjectDocumentation(
                    this.projectName,
                    this.projectVersion
                );

                if (result.success && result.data.hasDocumentation) {
                    this.documentation = result.data.documentation;
                    this.hasDocumentation = true;
                    // Auto-expand all dataflows
                    if (this.documentation.dataFlowDocumentation) {
                        this.expandedPanels = this.documentation.dataFlowDocumentation.map((_, index) => index);
                    }
                } else {
                    this.hasDocumentation = false;
                    this.documentation = null;
                }
            } catch (error) {
                console.error('Error loading documentation:', error);
                this.hasDocumentation = false;
            }
        },
        async generateDocumentation() {
            this.errorMessage = '';
            
            try {
                const result = await klcService.generateProjectDocumentation(
                    this.projectName,
                    this.projectVersion,
                    this.projectType
                );

                if (result.success && result.data.jobId) {
                    // Store generation state in Vuex
                    this.$store.commit('setDocumentationGeneration', {
                        isGenerating: true,
                        jobId: result.data.jobId,
                        jobStatus: {
                            status: 'pending',
                            totalDataFlows: result.data.totalDataFlows
                        },
                        projectName: this.projectName,
                        projectVersion: this.projectVersion,
                        startTime: Date.now()
                    });
                    // Polling now handled by DocumentationStatusIndicator
                } else {
                    this.errorMessage = result.error || 'Failed to start documentation generation.';
                }
            } catch (error) {
                console.error('Error starting documentation generation:', error);
                this.errorMessage = 'Failed to start documentation generation. Please try again.';
            }
        },
        async generateAllKnowledgeBase() {
            this.errorMessage = '';
            this.userStoriesErrorMessage = '';
            this.lineageErrorMessage = '';
            
            try {
                // Generate all three components
                await Promise.all([
                    this.generateDocumentation(),
                    this.generateUserStories(),
                    this.generateLineage()
                ]);
            } catch (error) {
                console.error('Error starting knowledge base generation:', error);
                this.errorMessage = 'Failed to start knowledge base generation. Please try again.';
            }
        },
        async downloadDocumentation() {
            try {
                await klcService.downloadProjectDocumentation(
                    this.projectName,
                    this.projectVersion
                );
            } catch (error) {
                console.error('Error downloading documentation:', error);
                this.errorMessage = 'Failed to download documentation. Please try again.';
            }
        },
        getNodeIcon(nodeType) {
            const iconMap = {
                'input-file': 'mdi-file-upload-outline',
                'output-file': 'mdi-file-download-outline',
                'input-database': 'mdi-database-arrow-right-outline',
                'output-database': 'mdi-database-arrow-left-outline',
                'data-transform': 'mdi-calculator-variant',
                'data-merge': 'mdi-set-merge',
                'sql-query': 'mdi-database-search',
                'invoke-service': 'mdi-arrow-decision',
                'decision-table': 'mdi-table',
                'data-filter': 'mdi-filter-outline',
                'data-purge': 'mdi-delete-variant',
                'replicate-file': 'mdi-content-duplicate',
                'agent': 'mdi-robot-outline',
                'decision-point': 'mdi-source-fork'
            };
            return iconMap[nodeType] || 'mdi-cube';
        },
        formatDate(dateString) {
            const date = new Date(dateString);
            return date.toLocaleString();
        },
        toSentenceCase(str) {
            if (!str) return '';
            return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
        },
        async loadAllKnowledgeBase() {
            this.isLoadingKnowledgeBase = true;
            try {
                await Promise.all([
                    this.loadDocumentation(true),
                    this.loadUserStories(true),
                    this.loadLineage(true)
                ]);
            } finally {
                this.isLoadingKnowledgeBase = false;
            }
        },
        async loadUserStories(showAlert = true) {
            if (!this.projectName || !this.projectVersion) {
                this.hasUserStories = false;
                return;
            }

            // Show success alert BEFORE loading if requested
            if (showAlert) {
                this.showUserStoriesSuccessAlert = true;
                this.isUserStoriesAlertSliding = false;
                this.visitedTabs['user-stories'] = false;
                // Start timer if already on user-stories tab
                if (this.activeTab === 'user-stories') {
                    this.startAlertTimer('user-stories');
                }
            }

            try {
                const result = await klcService.getUserStories(
                    this.projectName,
                    this.projectVersion
                );

                if (result.success && result.data.hasUserStories) {
                    this.userStories = {
                        ...result.data.userStories,
                        lastGenerated: result.data.lastUserStoriesGenerated
                    };
                    this.hasUserStories = true;
                    // Initialize edited stories from loaded data - now organized by dataFlow
                    this.editedStories = {};
                    if (this.userStories && this.userStories.dataFlows) {
                        this.userStories.dataFlows.forEach((dataFlow, dataFlowIndex) => {
                            this.editedStories[dataFlowIndex] = {};
                            if (dataFlow.features) {
                                dataFlow.features.forEach((feature, featureIndex) => {
                                    this.editedStories[dataFlowIndex][featureIndex] = feature.userStories.map(story => ({
                                        storyId: story.storyId,
                                        storyDetails: story.storyDetails,
                                        acceptanceCriteria: story.acceptanceCriteria,
                                        testCases: story.testCases
                                    }));
                                });
                            }
                        });
                    }
                    // Clear dirty state
                    this.dirtyFeatures.clear();
                    // Auto-expand all dataflows and features
                    if (this.userStories.dataFlows) {
                        this.expandedUserStoriesPanels = this.userStories.dataFlows.map((_, index) => index);
                        // Auto-expand all features within each data flow
                        this.expandedFeaturePanels = {};
                        this.userStories.dataFlows.forEach((dataFlow, dataFlowIndex) => {
                            if (dataFlow.features) {
                                this.expandedFeaturePanels[dataFlowIndex] = dataFlow.features.map((_, featureIndex) => featureIndex);
                            }
                        });
                    }
                } else {
                    this.hasUserStories = false;
                    this.userStories = null;
                }
            } catch (error) {
                console.error('Error loading user stories:', error);
                this.hasUserStories = false;
            }
        },
        async generateUserStories() {
            this.userStoriesErrorMessage = '';
            
            try {
                const result = await klcService.generateUserStories(
                    this.projectName,
                    this.projectVersion
                );

                if (result.success && result.data.jobId) {
                    // Store generation state in Vuex
                    this.$store.commit('setUserStoriesGeneration', {
                        isGenerating: true,
                        jobId: result.data.jobId,
                        jobStatus: {
                            status: 'pending',
                            totalDataFlows: result.data.totalDataFlows
                        },
                        projectName: this.projectName,
                        projectVersion: this.projectVersion,
                        startTime: Date.now()
                    });
                    // Polling now handled by DocumentationStatusIndicator
                } else {
                    this.userStoriesErrorMessage = result.error || 'Failed to start user stories generation.';
                }
            } catch (error) {
                console.error('Error starting user stories generation:', error);
                this.userStoriesErrorMessage = 'Failed to start user stories generation. Please try again.';
            }
        },
        async downloadUserStories() {
            try {
                await klcService.downloadUserStories(
                    this.projectName,
                    this.projectVersion
                );
            } catch (error) {
                console.error('Error downloading user stories:', error);
                this.userStoriesErrorMessage = 'Failed to download user stories. Please try again.';
            }
        },
        async saveFeatureChanges(dataFlowIndex, featureIndex) {
            const dirtyKey = `${dataFlowIndex}-${featureIndex}`;
            if (!this.dirtyFeatures.has(dirtyKey)) return;

            const editedFeatureStories = this.editedStories[dataFlowIndex]?.[featureIndex];
            if (!editedFeatureStories) return;

            const dataFlow = this.userStories.dataFlows[dataFlowIndex];
            if (!dataFlow) return;

            const dataFlowName = dataFlow.dataFlowName;

            try {
                // Save each modified story in the feature
                for (const editedStory of editedFeatureStories) {
                    // Find the original story to compare
                    const originalStory = dataFlow.features[featureIndex].userStories.find(
                        s => s.storyId === editedStory.storyId
                    );

                    if (!originalStory) continue;

                    // Check if storyDetails changed
                    if (editedStory.storyDetails !== originalStory.storyDetails) {
                        await klcService.updateUserStory(
                            this.projectName,
                            this.projectVersion,
                            dataFlowName,
                            editedStory.storyId,
                            'storyDetails',
                            editedStory.storyDetails
                        );
                    }

                    // Check if acceptanceCriteria changed
                    if (editedStory.acceptanceCriteria !== originalStory.acceptanceCriteria) {
                        await klcService.updateUserStory(
                            this.projectName,
                            this.projectVersion,
                            dataFlowName,
                            editedStory.storyId,
                            'acceptanceCriteria',
                            editedStory.acceptanceCriteria
                        );
                    }

                    // Check if testCases changed
                    if (editedStory.testCases !== originalStory.testCases) {
                        await klcService.updateUserStory(
                            this.projectName,
                            this.projectVersion,
                            dataFlowName,
                            editedStory.storyId,
                            'testCases',
                            editedStory.testCases
                        );
                    }
                }

                // Reload user stories to get updated data
                await this.loadUserStories(true);

                // Show success message
                this.showUserStoriesSuccessAlert = true;
                this.isUserStoriesAlertSliding = false;
                setTimeout(() => {
                    this.isUserStoriesAlertSliding = true;
                    setTimeout(() => {
                        this.showUserStoriesSuccessAlert = false;
                        this.isUserStoriesAlertSliding = false;
                    }, 500);
                }, 3000);

                // Clear dirty state for this feature
                this.dirtyFeatures.delete(dirtyKey);
            } catch (error) {
                console.error('Error saving feature changes:', error);
                this.userStoriesErrorMessage = 'Failed to save changes. Please try again.';
            }
        },
        onStoryEdit(dataFlowIndex, featureIndex, storyIndex, field, value) {
            if (!this.editedStories[dataFlowIndex]) {
                this.editedStories[dataFlowIndex] = {};
            }
            if (!this.editedStories[dataFlowIndex][featureIndex]) {
                this.editedStories[dataFlowIndex][featureIndex] = [];
            }
            if (!this.editedStories[dataFlowIndex][featureIndex][storyIndex]) {
                this.editedStories[dataFlowIndex][featureIndex][storyIndex] = {};
            }
            this.editedStories[dataFlowIndex][featureIndex][storyIndex][field] = value;
            this.dirtyFeatures.add(`${dataFlowIndex}-${featureIndex}`);
        },
        expandAllDataflows() {
            if (this.documentation && this.documentation.dataFlowDocumentation) {
                this.expandedPanels = this.documentation.dataFlowDocumentation.map((_, index) => index);
            }
        },
        collapseAllDataflows() {
            this.expandedPanels = [];
        },
        expandAllUserStories() {
            if (this.userStories && this.userStories.dataFlows) {
                this.expandedUserStoriesPanels = this.userStories.dataFlows.map((_, index) => index);
                // Also expand all features
                this.expandedFeaturePanels = {};
                this.userStories.dataFlows.forEach((dataFlow, dataFlowIndex) => {
                    if (dataFlow.features) {
                        this.expandedFeaturePanels[dataFlowIndex] = dataFlow.features.map((_, featureIndex) => featureIndex);
                    }
                });
            }
        },
        collapseAllUserStories() {
            this.expandedUserStoriesPanels = [];
            this.expandedFeaturePanels = {};
        },
        async loadLineage(showAlert = true) {
            if (!this.projectName || !this.projectVersion) return;

            // Show success alert BEFORE loading if requested
            if (showAlert) {
                this.showLineageSuccessAlert = true;
                this.isLineageAlertSliding = false;
                this.visitedTabs.lineage = false;
                // Start timer if already on lineage tab
                if (this.activeTab === 'lineage') {
                    this.startAlertTimer('lineage');
                }
            }

            try {
                const result = await klcService.getLineageData(
                    this.projectName,
                    this.projectVersion
                );

                if (result.success && result.data.hasLineage) {
                    this.hasLineage = true;
                    // lineageData should be an array
                    this.lineageData = result.data.lineage;
                    // Store lastGenerated separately
                    this.lastLineageGenerated = result.data.lastLineageGenerated;
                    this.lineageErrorMessage = '';
                    
                    // Reset diagrams ready state
                    this.diagramsReady = {};
                    
                    // Auto-expand all lineage panels
                    if (this.lineageData) {
                        this.expandedLineagePanels = this.lineageData.map((_, index) => index);
                    }

                    // Initialize Mermaid
                    this.$nextTick(() => {
                        this.initializeMermaid();
                        // Only render if on lineage tab
                        if (this.activeTab === 'lineage') {
                            setTimeout(() => {
                                this.renderAllMermaidDiagrams();
                            }, 100);
                        }
                    });
                } else {
                    this.hasLineage = false;
                    this.lineageData = null;
                }
            } catch (error) {
                console.error('Error loading lineage:', error);
                this.lineageErrorMessage = 'Failed to load lineage data.';
                this.hasLineage = false;
            }
        },
        async generateLineage() {
            this.lineageErrorMessage = '';
            
            try {
                const result = await klcService.generateLineage(
                    this.projectName,
                    this.projectVersion
                );

                if (result.success && result.data.jobId) {
                    // Store generation state in Vuex
                    this.$store.commit('setLineageGeneration', {
                        isGenerating: true,
                        jobId: result.data.jobId,
                        jobStatus: {
                            status: 'pending',
                            totalDataFlows: result.data.totalDataFlows
                        },
                        projectName: this.projectName,
                        projectVersion: this.projectVersion,
                        startTime: Date.now()
                    });
                    // Polling now handled by DocumentationStatusIndicator
                } else {
                    this.lineageErrorMessage = result.error || 'Failed to start lineage generation.';
                }
            } catch (error) {
                console.error('Error starting lineage generation:', error);
                this.lineageErrorMessage = 'Failed to start lineage generation. Please try again.';
            }
        },
        expandAllLineage() {
            if (this.lineageData) {
                this.expandedLineagePanels = this.lineageData.map((_, index) => index);
                // Re-render Mermaid diagrams after expansion
                this.$nextTick(() => {
                    this.initializeMermaid();
                });
            }
        },
        collapseAllLineage() {
            this.expandedLineagePanels = [];
        },
        initializeMermaid() {
            // Initialize Mermaid with theme support
            const theme = this.currentTheme === 'dark' ? 'dark' : 'default';
            
            mermaid.initialize({ 
                startOnLoad: false,
                theme: theme,
                flowchart: {
                    htmlLabels: true,
                    curve: 'basis',
                    padding: 20,
                    nodeSpacing: 70,
                    rankSpacing: 70,
                    useMaxWidth: false
                },
                maxTextSize: 90000,
                fontSize: 14,
                themeVariables: {
                    primaryColor: this.currentTheme === 'dark' ? '#90caf9' : '#1976d2',
                    primaryTextColor: this.currentTheme === 'dark' ? '#fff' : '#000',
                    primaryBorderColor: this.currentTheme === 'dark' ? '#64b5f6' : '#1565c0',
                    lineColor: this.currentTheme === 'dark' ? '#90caf9' : '#1976d2',
                    secondaryColor: this.currentTheme === 'dark' ? '#424242' : '#ffffff',
                    tertiaryColor: this.currentTheme === 'dark' ? '#616161' : '#e0e0e0',
                    fontSize: '14px',
                    fontFamily: 'Roboto, sans-serif'
                }
            });
        },
        async renderAllMermaidDiagrams() {
            // Wait for DOM to update and expansion panels to be visible
            await this.$nextTick();

            if (!this.lineageData || this.lineageData.length === 0) return;

            try {
                // Render each diagram that's in an expanded panel
                for (let index = 0; index < this.lineageData.length; index++) {
                    // Only render if panel is expanded
                    if (!this.expandedLineagePanels.includes(index)) continue;
                    
                    const flow = this.lineageData[index];
                    const elementId = `mermaid-${index}`;
                    
                    // Wait for expansion panel to be in DOM
                    await new Promise(resolve => setTimeout(resolve, 50));
                    
                    const element = document.getElementById(elementId);
                    
                    if (element && flow.mermaidDiagram) {
                        // Clear previous content
                        element.innerHTML = '';
                        
                        // Generate unique ID for this render
                        const diagramId = `mermaid-diagram-${index}-${Date.now()}`;
                        
                        // Render the diagram
                        const { svg } = await mermaid.render(diagramId, flow.mermaidDiagram);
                        element.innerHTML = svg;
                        
                        // Wait for SVG to be in DOM and container to have dimensions
                        await this.$nextTick();

                        // Auto-fit diagram to container immediately (no visible animation)
                        // await new Promise(resolve => setTimeout(resolve, 500));

                        this.autoFitDiagram(index);

                        this.diagramsReady[index] = true;
                    }
                }
            } catch (error) {
                console.error('Error rendering Mermaid diagrams:', error);
                this.lineageErrorMessage = 'Error rendering lineage diagrams. Please try regenerating.';
            }
        },
        dismissLineageAlert() {
            this.showLineageSuccessAlert = false;
        },
        initDiagramTransform(index) {
            if (!this.diagramTransforms[index]) {
                this.diagramTransforms[index] = {
                    scale: 1,
                    translateX: 0,
                    translateY: 0,
                    isPanning: false,
                    startX: 0,
                    startY: 0,
                    baselineScale: 1 // The auto-fit scale that represents 100%
                };
            }
        },
        getDiagramTransform(index) {
            const transform = this.diagramTransforms[index] || { scale: 1, translateX: 0, translateY: 0 };
            const isReady = this.diagramsReady[index];
            
            // When using CSS zoom, we need to adjust translate values because zoom affects the coordinate space
            const adjustedTranslateX = transform.translateX / transform.scale;
            const adjustedTranslateY = transform.translateY / transform.scale;
            
            return {
                transform: `translate(${adjustedTranslateX}px, ${adjustedTranslateY}px)`,
                zoom: transform.scale, // Use CSS zoom for crisp rendering
                transformOrigin: 'top left',
                transition: 'none',
                visibility: isReady ? 'visible' : 'hidden' // Hide until positioned
            };
        },

        autoFitDiagram(index) {
            // Use setTimeout to ensure SVG is fully rendered and measurable
            setTimeout(() => {
                const mermaidElement = document.querySelector(`#mermaid-${index}`);
                if (!mermaidElement) {
                    console.warn(`Mermaid element #mermaid-${index} not found`);
                    return;
                }
                
                const containerElement = mermaidElement.parentElement;
                const diagramElement = mermaidElement.querySelector('svg');
                
                if (!containerElement || !diagramElement) {
                    console.warn(`Container or SVG not found for diagram ${index}`);
                    return;
                }
                
                const containerWidth = containerElement.clientWidth;
                const containerHeight = containerElement.clientHeight;
                
                if (containerWidth === 0 || containerHeight === 0) {
                    console.warn(`Container has no dimensions for diagram ${index}`);
                    return;
                }
                
                // Get actual SVG dimensions
                const bbox = diagramElement.getBBox();
                const diagramWidth = bbox.width;
                const diagramHeight = bbox.height;

                if (diagramWidth === 0 || diagramHeight === 0) {
                    console.warn(`Diagram has no dimensions for diagram ${index}`);
                    return;
                }

                // Add some padding
                const padding = 40;
                
                // Calculate scale to fit diagram within container
                const scaleX = (containerWidth - padding) / diagramWidth;
                const scaleY = (containerHeight - padding) / diagramHeight;
                const scale = Math.min(scaleX, scaleY, 1); // Use the smaller scale, don't scale up beyond 100%
                
                // Center the diagram in the container
                const translateX = (containerWidth - diagramWidth * scale) / 2;
                const translateY = (containerHeight - diagramHeight * scale) / 2;
                
                this.initDiagramTransform(index);
                this.diagramTransforms[index].scale = scale;
                this.diagramTransforms[index].baselineScale = scale; // Set baseline for 100% display
                this.diagramTransforms[index].translateX = translateX;
                this.diagramTransforms[index].translateY = translateY;
            }, 100);
        },
        startPan(event, index) {
            this.initDiagramTransform(index);
            const transform = this.diagramTransforms[index];
            transform.isPanning = true;
            transform.startX = event.clientX - transform.translateX;
            transform.startY = event.clientY - transform.translateY;
            
            const onMouseMove = (e) => {
                if (transform.isPanning) {
                    transform.translateX = e.clientX - transform.startX;
                    transform.translateY = e.clientY - transform.startY;
                }
            };
            
            const onMouseUp = () => {
                transform.isPanning = false;
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseUp);
            };
            
            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
        },
        handleWheel(event, index) {
            event.preventDefault();
            this.initDiagramTransform(index);
            const transform = this.diagramTransforms[index];
            
            const delta = event.deltaY > 0 ? -0.1 : 0.1;
            const newScale = Math.min(Math.max(0.1, transform.scale + delta), 5);
            
            // Get mouse position relative to container
            const rect = event.currentTarget.getBoundingClientRect();
            const mouseX = event.clientX - rect.left;
            const mouseY = event.clientY - rect.top;
            
            // Calculate new translate to zoom towards mouse position
            const scaleRatio = newScale / transform.scale;
            transform.translateX = mouseX - (mouseX - transform.translateX) * scaleRatio;
            transform.translateY = mouseY - (mouseY - transform.translateY) * scaleRatio;
            transform.scale = newScale;
        },
        zoomIn(index) {
            this.initDiagramTransform(index);
            const transform = this.diagramTransforms[index];
            transform.scale = Math.min(transform.scale + 0.2, 5);
        },
        zoomOut(index) {
            this.initDiagramTransform(index);
            const transform = this.diagramTransforms[index];
            transform.scale = Math.max(transform.scale - 0.2, 0.1);
        },
        resetZoom(index) {
            this.autoFitDiagram(index);
        },
        openFullscreen(index, flowName) {
            this.fullscreenIndex = index;
            this.fullscreenFlowName = flowName;
            this.fullscreenDialog = true;
            
            // Wait for dialog to render then clone the diagram
            this.$nextTick(() => {
                setTimeout(() => {
                    const sourceElement = document.querySelector(`#mermaid-${index} svg`);
                    const targetElement = document.getElementById(`mermaid-fullscreen-${index}`);
                    
                    if (sourceElement && targetElement) {
                        // Clone the SVG
                        const clonedSvg = sourceElement.cloneNode(true);
                        targetElement.innerHTML = '';
                        targetElement.appendChild(clonedSvg);
                        
                        // Auto-fit the diagram in fullscreen
                        setTimeout(() => {
                            this.autoFitDiagram(index);
                        }, 100);
                    }
                }, 100);
            });
        },
        closeFullscreen() {
            this.autoFitDiagram(this.fullscreenIndex);
            this.autoFitDiagram(this.fullscreenIndex);
            this.fullscreenDialog = false;
            this.fullscreenIndex = null;
            this.fullscreenFlowName = '';
        },
        async downloadIndividualLineageSVG(index, flowName) {
            try {
                const svgElement = document.querySelector(`#mermaid-${index} svg`);
                if (!svgElement) {
                    this.lineageErrorMessage = 'Could not find diagram to download. Please ensure the diagram is rendered.';
                    return;
                }
                
                // Clone the SVG to avoid modifying the displayed one
                const svgClone = svgElement.cloneNode(true);
                
                // Add title element with flow name
                const titleElement = document.createElementNS('http://www.w3.org/2000/svg', 'title');
                titleElement.textContent = flowName;
                svgClone.insertBefore(titleElement, svgClone.firstChild);
                
                // Ensure SVG has proper namespace and attributes
                svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
                svgClone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
                
                // Inline all computed styles from the rendered SVG
                this.inlineStyles(svgClone);
                
                // Serialize the SVG
                const serializer = new XMLSerializer();
                const svgString = serializer.serializeToString(svgClone);
                
                // Add XML declaration
                const svgContent = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + svgString;
                
                // Download using klcService
                await klcService.downloadLineageSVG(
                    this.projectName,
                    this.projectVersion,
                    flowName,
                    svgContent
                );
            } catch (error) {
                console.error('Error downloading lineage SVG:', error);
                this.lineageErrorMessage = 'Failed to download lineage diagram. Please try again.';
            }
        },
        async downloadAllLineageSVGs() {
            try {
                const svgDataArray = [];
                
                // Collect all SVG data
                for (let index = 0; index < this.lineageData.length; index++) {
                    const flow = this.lineageData[index];
                    const svgElement = document.querySelector(`#mermaid-${index} svg`);
                    
                    if (!svgElement) {
                        console.warn(`Could not find diagram for ${flow.flowName}`);
                        continue;
                    }
                    
                    // Clone the SVG
                    const svgClone = svgElement.cloneNode(true);
                    
                    // Add title element with flow name
                    const titleElement = document.createElementNS('http://www.w3.org/2000/svg', 'title');
                    titleElement.textContent = flow.flowName;
                    svgClone.insertBefore(titleElement, svgClone.firstChild);
                    
                    // Ensure SVG has proper namespace and attributes
                    svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
                    svgClone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
                    
                    // Inline all computed styles from the rendered SVG
                    this.inlineStyles(svgClone);
                    
                    // Serialize the SVG
                    const serializer = new XMLSerializer();
                    const svgString = serializer.serializeToString(svgClone);
                    const svgContent = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + svgString;
                    
                    svgDataArray.push({
                        flowName: flow.flowName,
                        svgContent: svgContent
                    });
                }
                
                if (svgDataArray.length === 0) {
                    this.lineageErrorMessage = 'No diagrams available to download.';
                    return;
                }
                
                // Download all SVGs
                await klcService.downloadAllLineageSVGs(
                    this.projectName,
                    this.projectVersion,
                    svgDataArray
                );
            } catch (error) {
                console.error('Error downloading all lineage SVGs:', error);
                this.lineageErrorMessage = 'Failed to download lineage diagrams. Please try again.';
            }
        },
        inlineStyles(svgElement) {
            // Copy computed styles from rendered elements to inline styles
            const allElements = svgElement.querySelectorAll('*');
            
            allElements.forEach(element => {
                const computedStyle = window.getComputedStyle(element);
                
                // Important style properties to preserve
                const importantProps = [
                    'fill', 'stroke', 'stroke-width', 'stroke-dasharray',
                    'font-family', 'font-size', 'font-weight', 'font-style',
                    'color', 'background-color', 'opacity',
                    'text-anchor', 'dominant-baseline', 'line-height'
                ];
                
                let inlineStyle = '';
                importantProps.forEach(prop => {
                    const value = computedStyle.getPropertyValue(prop);
                    if (value && value !== 'none' && value !== 'normal') {
                        inlineStyle += `${prop}: ${value}; `;
                    }
                });
                
                if (inlineStyle) {
                    element.setAttribute('style', inlineStyle);
                }
                
                // Preserve SVG-specific attributes that affect text layout
                if (element.tagName === 'foreignObject') {
                    // Ensure foreignObject dimensions are preserved
                    if (!element.hasAttribute('width') && element.getBoundingClientRect().width) {
                        element.setAttribute('width', element.getBoundingClientRect().width);
                    }
                    if (!element.hasAttribute('height') && element.getBoundingClientRect().height) {
                        element.setAttribute('height', element.getBoundingClientRect().height);
                    }
                }
                
                // For text elements, preserve text wrapping attributes
                if (element.tagName === 'text' || element.tagName === 'tspan') {
                    // Preserve existing attributes
                    const textAttrs = ['x', 'y', 'dx', 'dy', 'text-anchor', 'dominant-baseline'];
                    textAttrs.forEach(attr => {
                        if (element.hasAttribute(attr)) {
                            element.setAttribute(attr, element.getAttribute(attr));
                        }
                    });
                }
            });
            
            // Add CSS for text wrapping in foreignObject elements
            const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
            style.textContent = `
                foreignObject {
                    overflow: visible;
                }
                foreignObject > div {
                    white-space: pre-wrap !important;
                    word-wrap: break-word !important;
                    overflow-wrap: break-word !important;
                    display: block !important;
                }
                .nodeLabel {
                    white-space: pre-wrap !important;
                    word-wrap: break-word !important;
                    overflow: visible !important;
                    line-height: 1.4 !important;
                }
            `;
            svgElement.insertBefore(style, svgElement.firstChild);
        },
        startAlertTimer(tabName) {
            this.visitedTabs[tabName] = true;
            
            const alertConfig = {
                'documentation': {
                    slidingFlag: 'isAlertSliding',
                    showFlag: 'showSuccessAlert'
                },
                'user-stories': {
                    slidingFlag: 'isUserStoriesAlertSliding',
                    showFlag: 'showUserStoriesSuccessAlert'
                },
                'lineage': {
                    slidingFlag: 'isLineageAlertSliding',
                    showFlag: 'showLineageSuccessAlert'
                }
            };
            
            const config = alertConfig[tabName];
            if (!config) return;
            
            setTimeout(() => {
                this[config.slidingFlag] = true;
                setTimeout(() => {
                    this[config.showFlag] = false;
                    this[config.slidingFlag] = false;
                }, 500);
            }, 6000);
        }
    },
    mounted() {
        // Initialize Mermaid
        this.initializeMermaid();
        
        // Check for tab query parameter and set initial tab
        if (this.$route.query.tab === 'user-stories') {
            this.activeTab = 'user-stories';
        } else if (this.$route.query.tab === 'lineage') {
            this.activeTab = 'lineage';
        }
        
        if (this.projectName && this.projectVersion) {
            this.loadAllKnowledgeBase();
        }
    },
    watch: {
        projectName() {
            // Load documentation when project changes
            this.loadAllKnowledgeBase();
        },
        projectVersion() {
            // Load documentation when project version changes
            this.loadAllKnowledgeBase();
        },
        // Watch for documentation completion from DocumentationStatusIndicator
        '$store.state.documentationGeneration.documentationReady'(status) {
            if (status === 'completed') {
                this.$nextTick(() => {
                    this.loadDocumentation(true);
                });
                // Reset flag after handling
                this.$store.commit('setDocumentationReady', false);
            } else if (status === 'failed') {
                this.errorMessage = 'Documentation generation failed.';
                this.$store.commit('setDocumentationReady', false);
            }
        },
        // Watch for user stories completion from DocumentationStatusIndicator
        '$store.state.userStoriesGeneration.userStoriesReady'(status) {
            if (status === 'completed') {
                this.$nextTick(() => {
                    this.loadUserStories(true);
                });
                // Reset flag after handling
                this.$store.commit('setUserStoriesReady', false);
            } else if (status === 'failed') {
                this.userStoriesErrorMessage = 'User stories generation failed.';
                this.$store.commit('setUserStoriesReady', false);
            }
        },
        // Watch for lineage completion from DocumentationStatusIndicator
        '$store.state.lineageGeneration.lineageReady'(status) {
            if (status === 'completed') {
                this.$nextTick(() => {
                    this.loadLineage(true);
                });
                // Reset flag after handling
                this.$store.commit('setLineageReady', false);
            } else if (status === 'failed') {
                this.lineageErrorMessage = 'Lineage generation failed.';
                this.$store.commit('setLineageReady', false);
            }
        },
        activeTab(newTab) {
            // Start fade timer when first visiting a tab that has an alert showing
            // Ability to add new tabs with alerts in the future
            const alertMap = {
                'documentation': 'showSuccessAlert',
                'user-stories': 'showUserStoriesSuccessAlert',
                'lineage': 'showLineageSuccessAlert'
            };
            
            const alertFlag = alertMap[newTab];
            if (alertFlag && !this.visitedTabs[newTab] && this[alertFlag]) {
                this.startAlertTimer(newTab);
            }
            
            // Render Mermaid diagrams when switching to lineage tab
            if (newTab === 'lineage' && this.hasLineage && this.lineageData) {
                // Check if diagrams need to be rendered
                const needsRendering = this.lineageData.some((_, index) => !this.diagramsReady[index]);
                if (needsRendering) {
                    this.$nextTick(() => {
                        setTimeout(() => {
                            this.renderAllMermaidDiagrams();
                        }, 100);
                    });
                }
            }
        },
        currentTheme() {
            // Re-initialize Mermaid with new theme and re-render diagrams
            this.initializeMermaid();
            if (this.hasLineage && this.activeTab === 'lineage') {
                this.$nextTick(() => {
                    this.renderAllMermaidDiagrams();
                });
            }
        },
        expandedLineagePanels() {
            // Re-render diagrams when panels are expanded
            if (this.hasLineage && this.activeTab === 'lineage') {
                this.$nextTick(() => {
                    this.renderAllMermaidDiagrams();
                });
            }
        }
    }
};
</script>

<style lang="scss" scoped>
.documentation-container {
    height: calc(100vh - 64px);
    overflow-y: auto;
    padding-top: 0px;
}

.content-wrapper {
    position: relative;
}

// Sticky tab header with buttons
.sticky-header {
    position: sticky;
    top: 0;
    z-index: 10;
    background-color: rgb(var(--v-theme-accent1));
    padding: 16px 0;
    margin: 0 0 16px 0;
    padding-left: 24px;
    padding-right: 24px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.sticky-header .d-flex.align-center.mb-4 {
    margin-bottom: 0 !important;
}

.project-summary {
    font-size: 1rem;
    font-family: Roboto, sans-serif;
    color: rgba(0, 0, 0, 0.87);
}

.v-theme--dark .project-summary {
    color: rgba(255, 255, 255, 0.87);
}

:deep(.v-expansion-panel-title) {
    font-family: Roboto, sans-serif !important;
    font-weight: 500;
}

:deep(.v-expansion-panel) {
    background-color: transparent !important;
    margin-bottom: 16px;
    border-bottom: 1px solid rgb(var(--v-theme-accent2));
    padding-bottom: 16px;
}

:deep(.v-expansion-panel:last-child) {
    border-bottom: none;
}

/* Feature panels within data flows */
:deep(.feature-panels .v-expansion-panel) {
    background-color: transparent !important;
    margin-bottom: 16px;
    border-bottom: 1px solid rgba(var(--v-theme-accent2), 0.5);
    padding-bottom: 16px;
}

:deep(.feature-panels .v-expansion-panel:last-child) {
    border-bottom: none;
}

:deep(.v-expansion-panel-text) {
    font-family: Roboto, sans-serif !important;
}

:deep(.v-card-title) {
    font-family: Roboto, sans-serif !important;
}

:deep(.v-data-table) {
    background-color: transparent !important;
}

:deep(.v-data-table thead th) {
    font-weight: 600;
    font-family: Roboto, sans-serif !important;
    padding: 16px 12px !important;
    background-color: rgb(var(--v-theme-accent2)) !important;
}

:deep(.v-data-table tbody td) {
    font-family: Roboto, sans-serif !important;
    font-size: 1rem !important;
    padding: 16px 12px !important;
    background-color: transparent !important;
}

:deep(.v-data-table tbody tr) {
    background-color: transparent !important;
}

:deep(.v-data-table-footer) {
    display: none;
}

.slide-out {
    animation: slideOutLeft 0.5s ease-in forwards;
}

@keyframes slideOutLeft {
    from {
        transform: translateX(0);
        opacity: 1;
    }
    to {
        transform: translateX(-100vw);
        opacity: 0;
    }
}

/* Story textarea styling - show outline only on focus */
.story-textarea :deep(.v-field) {
    border: 1px solid transparent !important;
    box-shadow: none !important;
    background-color: transparent !important;
}

.story-textarea :deep(.v-field--focused) {
    border: 1px solid rgba(var(--v-theme-primary), 0.5) !important;
    box-shadow: 0 0 0 1px rgba(var(--v-theme-primary), 0.2) !important;
    background-color: rgb(var(--v-theme-accent1)) !important;
}

.story-textarea :deep(.v-field:hover:not(.v-field--focused)) {
    border: 1px solid rgba(0, 0, 0, 0.15) !important;
    background-color: rgba(0, 0, 0, 0.02) !important;
}

.v-theme--dark .story-textarea :deep(.v-field:hover:not(.v-field--focused)) {
    border: 1px solid rgba(255, 255, 255, 0.15) !important;
    background-color: rgba(255, 255, 255, 0.02) !important;
}

.lineage-container {
    height: calc(100vh - 300px);
    display: flex;
    align-items: center;
}

/* Mermaid diagram container styling */
.mermaid-container-wrapper {
    position: relative;
    width: 100%;
    border: 1px solid rgba(0, 0, 0, 0.12);
    border-radius: 4px;
    overflow: hidden;
    min-height: 600px;
}

.v-theme--dark .mermaid-container-wrapper {
    border-color: rgba(255, 255, 255, 0.12);
}

.diagram-loading-overlay {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background-color: rgb(var(--v-theme-surface));
    z-index: 20;
}

.mermaid-controls {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 8px;
    background-color: rgba(var(--v-theme-surface), 0.95);
    padding: 4px;
    border-radius: 4px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.mermaid-container {
    width: 100%;
    height: 600px;
    overflow: hidden;
    position: relative;
    background-color: rgb(var(--v-theme-surface));
}

.mermaid-diagram {
    will-change: transform;
    user-select: none;
    display: inline-block;
}

/* Ensure Mermaid SVG text doesn't get truncated */
:deep(.mermaid-diagram svg) {
    display: block;
    max-width: none !important;
    height: auto;
    overflow: visible !important;
}

:deep(.mermaid-diagram foreignObject) {
    overflow: visible !important;
}

:deep(.mermaid-diagram .nodeLabel) {
    font-family: Roboto, sans-serif !important;
    font-size: 14px !important;
    line-height: 1.4 !important;
    white-space: pre-wrap !important;
    word-wrap: break-word !important;
    overflow: visible !important;
}

:deep(.mermaid-diagram .node rect),
:deep(.mermaid-diagram .node circle),
:deep(.mermaid-diagram .node polygon) {
    min-width: 150px !important;
    overflow: visible !important;
}

:deep(.mermaid-diagram .label) {
    overflow: visible !important;
}

:deep(.mermaid-diagram text) {
    font-family: Roboto, sans-serif !important;
}

/* Fullscreen dialog styling */
.fullscreen-content {
    height: calc(100vh - 64px);
    overflow: hidden;
}

.fullscreen-wrapper {
    height: 100%;
    min-height: 100%;
    border: none;
    border-radius: 0;
}

.fullscreen-container {
    height: calc(100vh - 64px) !important;
}
</style>

