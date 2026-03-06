<template>
    <v-card
        v-if="shouldShowIndicator"
        class="status-indicator"
        :class="{ 'completed': isCompleted, 'failed': isFailed, 'fade-out': fadeOut }"
        elevation="8"
        :style="indicatorStyle"
        @mousedown="startDrag"
        @click="navigateToDocumentation"
    >
        <v-card-text class="pa-3">
            <div class="d-flex align-center">
                <v-icon class="drag-handle mr-2" size="small">mdi-drag</v-icon>
                
                <!-- Generating state -->
                <v-progress-circular
                    v-if="isGenerating"
                    indeterminate
                    :size="32"
                    :width="3"
                    color="primary"
                    class="mr-3"
                ></v-progress-circular>
                
                <!-- Completed state -->
                <v-icon
                    v-else-if="isCompleted"
                    color="success"
                    size="32"
                    class="mr-3"
                >mdi-check-circle</v-icon>
                
                <!-- Failed state -->
                <v-icon
                    v-else-if="isFailed"
                    color="error"
                    size="32"
                    class="mr-3"
                >mdi-alert-circle</v-icon>
                
                <div class="flex-grow-1">
                    <!-- Generating -->
                    <template v-if="isGenerating">
                        <div class="text-subtitle-2 font-weight-bold">
                            {{ generatingTitle }}
                        </div>
                        <div class="text-caption" v-if="totalDataFlows > 0">
                            {{ totalDataFlows }} {{ totalDataFlows === 1 ? 'dataflow' : 'dataflows' }}
                        </div>
                        <div class="text-caption text-grey">
                            Click to view progress
                        </div>
                    </template>
                    
                    <!-- Completed -->
                    <template v-else-if="isCompleted">
                        <div class="text-subtitle-2 font-weight-bold">
                            {{ completedTitle }}
                        </div>
                        <div class="text-caption">
                            Click to view {{ targetTabName }}
                        </div>
                    </template>
                    
                    <!-- Failed -->
                    <template v-else-if="isFailed">
                        <div class="text-subtitle-2 font-weight-bold">
                            Generation Failed
                        </div>
                        <div class="text-caption">
                            Click to view details
                        </div>
                    </template>
                </div>
                
                <v-btn
                    icon="mdi-close"
                    variant="text"
                    size="small"
                    @click.stop="dismiss"
                ></v-btn>
            </div>
        </v-card-text>
    </v-card>
</template>

<script>
export default {
    name: 'DocumentationStatusIndicator',
    data() {
        return {
            dismissed: false,
            isDragging: false,
            dragStartX: 0,
            dragStartY: 0,
            positionX: null,
            positionY: null,
            startPosX: 0,
            startPosY: 0,
            pollingInterval: null,
            completionStatus: null, // 'completed' or 'failed'
            lastCompletedType: null, // Array of completed types or single type
            fadeOut: false,
            autoHideTimeout: null,
            pendingCompletions: [] // Track components that completed while others are still generating
        };
    },
    computed: {
        documentationGeneration() {
            return this.$store.state.documentationGeneration;
        },
        userStoriesGeneration() {
            return this.$store.state.userStoriesGeneration;
        },
        lineageGeneration() {
            return this.$store.state.lineageGeneration;
        },
        isGenerating() {
            return this.documentationGeneration.isGenerating || 
                   this.userStoriesGeneration.isGenerating || 
                   this.lineageGeneration.isGenerating;
        },
        isGeneratingUserStories() {
            return this.userStoriesGeneration.isGenerating;
        },
        activeGenerationTypes() {
            const types = [];
            if (this.documentationGeneration.isGenerating) types.push('documentation');
            if (this.userStoriesGeneration.isGenerating) types.push('user-stories');
            if (this.lineageGeneration.isGenerating) types.push('lineage');
            return types;
        },
        generationType() {
            const count = this.activeGenerationTypes.length;
            
            if (count === 0) return null;
            if (count === 3) return 'all'; // All three components
            if (count > 1) return 'multiple'; // Two components
            return this.activeGenerationTypes[0]; // Single component
        },
        generatingTitle() {
            const count = this.activeGenerationTypes.length;
            
            if (count === 3) {
                return 'Generating Knowledge Base';
            } else if (count === 2) {
                // Show specific components being generated
                const names = this.activeGenerationTypes.map(type => {
                    if (type === 'documentation') return 'Documentation';
                    if (type === 'user-stories') return 'Requirements';
                    if (type === 'lineage') return 'Lineage';
                    return type;
                });
                return `Generating ${names.join(' & ')}`;
            } else if (count === 1) {
                const type = this.activeGenerationTypes[0];
                if (type === 'documentation') return 'Generating Documentation';
                if (type === 'user-stories') return 'Generating Requirements';
                if (type === 'lineage') return 'Generating Lineage';
            }
            return 'Generating';
        },
        completedTitle() {
            if (this.completionStatus === 'completed') {
                if (Array.isArray(this.lastCompletedType)) {
                    const count = this.lastCompletedType.length;
                    if (count === 3) {
                        return 'Knowledge Base Ready!';
                    } else if (count === 2) {
                        const names = this.lastCompletedType.map(type => {
                            if (type === 'documentation') return 'Documentation';
                            if (type === 'user-stories') return 'Requirements';
                            if (type === 'lineage') return 'Lineage';
                            return type;
                        });
                        return `${names.join(' & ')} Ready!`;
                    }
                }
                
                // Handle single completion or old format
                const type = Array.isArray(this.lastCompletedType) ? this.lastCompletedType[0] : this.lastCompletedType;
                if (type === 'user-stories') return 'Requirements Ready!';
                if (type === 'lineage') return 'Lineage Ready!';
                if (type === 'documentation') return 'Documentation Ready!';
            }
            return 'Ready!';
        },
        targetTabName() {
            const type = Array.isArray(this.lastCompletedType) ? this.lastCompletedType[0] : this.lastCompletedType;
            
            if (Array.isArray(this.lastCompletedType) && this.lastCompletedType.length > 1) {
                return 'results';
            }
            if (type === 'user-stories') return 'requirements';
            if (type === 'lineage') return 'lineage';
            return 'documentation';
        },
        totalDataFlows() {
            // Use whichever job has dataflow count
            return this.documentationGeneration.jobStatus?.totalDataFlows || 
                   this.userStoriesGeneration.jobStatus?.totalDataFlows ||
                   this.lineageGeneration.jobStatus?.totalDataFlows || 
                   0;
        },
        jobStatus() {
            // Return whichever job is active, or documentation by default
            if (this.userStoriesGeneration.isGenerating) {
                return this.userStoriesGeneration.jobStatus;
            }
            if (this.lineageGeneration.isGenerating) {
                return this.lineageGeneration.jobStatus;
            }
            return this.documentationGeneration.jobStatus;
        },
        currentTab() {
            return this.$route.name;
        },
        projectName() {
            return this.$store.state.projectName;
        },
        shouldShowIndicator() {
            // Show if generating OR completed, not on documentation tab, and not dismissed
            return (this.isGenerating || this.completionStatus) && this.currentTab !== 'documentation' && !this.dismissed;
        },
        isCompleted() {
            return this.completionStatus === 'completed';
        },
        isFailed() {
            return this.completionStatus === 'failed';
        },
        indicatorStyle() {
            if (this.positionX !== null && this.positionY !== null) {
                return {
                    left: `${this.positionX}px`,
                    top: `${this.positionY}px`,
                    right: 'auto',
                    bottom: 'auto',
                    transform: 'none'
                };
            }
            return {};
        }
    },
    methods: {
        navigateToDocumentation() {
            if (!this.isDragging) {
                // Only fade out if completed or failed, otherwise just navigate
                if (this.completionStatus) {
                    // Trigger fade-out animation for completed/failed states
                    this.fadeOut = true;
                    
                    // After animation completes, navigate and dismiss
                    setTimeout(() => {
                        // Close left navigation bar
                        if (this.$store.state.leftBarOpen) {
                            this.$store.commit('toggleLeftBar');
                        }
                        
                        // Navigate to appropriate tab based on what completed
                        const type = Array.isArray(this.lastCompletedType) ? this.lastCompletedType[0] : this.lastCompletedType;
                        
                        if (type === 'user-stories') {
                            this.$router.push({ name: 'documentation', query: { tab: 'user-stories' } });
                        } else if (type === 'lineage') {
                            this.$router.push({ name: 'documentation', query: { tab: 'lineage' } });
                        } else {
                            this.$router.push({ name: 'documentation' });
                        }
                        
                        this.dismiss();
                    }, 500); // Match animation duration
                } else {
                    // Navigate without dismissing during generation
                    // Determine which tab to show based on what's generating
                    if (this.$store.state.leftBarOpen) {
                        this.$store.commit('toggleLeftBar');
                    }
                    
                    // If user stories is generating, go to user-stories tab
                    if (this.isGeneratingUserStories) {
                        this.$router.push({ name: 'documentation', query: { tab: 'user-stories' } });
                    } else if (this.lineageGeneration.isGenerating) {
                        this.$router.push({ name: 'documentation', query: { tab: 'lineage' } });
                    } else {
                        // Otherwise go to documentation tab
                        this.$router.push({ name: 'documentation' });
                    }
                }
            }
        },
        dismiss() {
            this.clearAutoHideTimeout();
            this.dismissed = true;
            this.completionStatus = null;
            this.lastCompletedType = null;
            this.fadeOut = false;
        },
        startAutoHideTimer() {
            // Clear any existing timeout
            this.clearAutoHideTimeout();
            
            // Start 7-second timer
            this.autoHideTimeout = setTimeout(() => {
                this.fadeOut = true;
                // After animation completes, dismiss
                setTimeout(() => {
                    this.dismiss();
                }, 500); // Match animation duration
            }, 7000);
        },
        clearAutoHideTimeout() {
            if (this.autoHideTimeout) {
                clearTimeout(this.autoHideTimeout);
                this.autoHideTimeout = null;
            }
        },
        startDrag(event) {
            // Only start drag if clicking on the card, not on buttons
            if (event.target.closest('.v-btn')) {
                return;
            }

            this.isDragging = false;
            this.dragStartX = event.clientX;
            this.dragStartY = event.clientY;

            // Get current position
            const rect = event.currentTarget.getBoundingClientRect();
            this.startPosX = this.positionX !== null ? this.positionX : rect.left;
            this.startPosY = this.positionY !== null ? this.positionY : rect.top;

            document.addEventListener('mousemove', this.onDrag);
            document.addEventListener('mouseup', this.stopDrag);
            
            event.preventDefault();
        },
        onDrag(event) {
            const deltaX = event.clientX - this.dragStartX;
            const deltaY = event.clientY - this.dragStartY;

            // Consider it a drag if moved more than 5 pixels
            if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
                this.isDragging = true;
            }

            if (this.isDragging) {
                this.positionX = this.startPosX + deltaX;
                this.positionY = this.startPosY + deltaY;

                // Keep within viewport bounds
                const maxX = window.innerWidth - 300; // card min-width
                const maxY = window.innerHeight - 100; // approximate card height
                
                this.positionX = Math.max(0, Math.min(this.positionX, maxX));
                this.positionY = Math.max(0, Math.min(this.positionY, maxY));
            }
        },
        stopDrag() {
            document.removeEventListener('mousemove', this.onDrag);
            document.removeEventListener('mouseup', this.stopDrag);
            
            // Reset drag state after a short delay to prevent click event
            setTimeout(() => {
                this.isDragging = false;
            }, 100);
        },
        startPolling() {
            if (this.pollingInterval) return; // Already polling
            this.pollingInterval = setInterval(async () => {
                await this.checkJobStatus();
            }, 5000);
        },
        stopPolling() {
            if (this.pollingInterval) {
                clearInterval(this.pollingInterval);
                this.pollingInterval = null;
            }
        },
        async checkJobStatus() {
            const klcService = require('@/klcService').default;
            
            // Check documentation job if active
            if (this.documentationGeneration.isGenerating) {
                await this.checkDocumentationJob(klcService);
            }
            
            // Check user stories job if active
            if (this.userStoriesGeneration.isGenerating) {
                await this.checkUserStoriesJob(klcService);
            }
            
            // Check lineage job if active
            if (this.lineageGeneration.isGenerating) {
                await this.checkLineageJob(klcService);
            }
        },
        async checkDocumentationJob(klcService) {
            const { jobId, projectName, projectVersion, startTime } = this.documentationGeneration;
            
            if (!jobId) return;

            // Check 10-minute timeout
            const elapsed = Date.now() - startTime;
            if (elapsed > 600000) {
                this.stopPolling();
                this.$store.commit('clearDocumentationGeneration');
                return;
            }

            try {
                const result = await klcService.checkDocumentationJobStatus(
                    projectName,
                    projectVersion,
                    jobId
                );

                if (result.success && result.data) {
                    this.$store.commit('updateDocumentationStatus', result.data);

                    if (result.data.status === 'completed' || result.data.status === 'failed') {
                        // Clear generation state first
                        this.$store.commit('clearDocumentationGeneration');
                        
                        // Notify DocumentationView
                        this.$store.commit('setDocumentationReady', result.data.status);
                        
                        // Track completion
                        if (!this.pendingCompletions.includes('documentation')) {
                            this.pendingCompletions.push('documentation');
                        }
                        
                        // Check if all generating components are now complete
                        const othersStillGenerating = this.userStoriesGeneration.isGenerating || this.lineageGeneration.isGenerating;
                        if (!othersStillGenerating && this.currentTab !== 'documentation') {
                            this.completionStatus = result.data.status;
                            this.lastCompletedType = this.pendingCompletions.length > 1 ? [...this.pendingCompletions] : this.pendingCompletions[0];
                            this.pendingCompletions = [];
                            this.startAutoHideTimer();
                        }
                    }
                }
            } catch (error) {
                console.error('Error checking documentation job status:', error);
            }
        },
        async checkUserStoriesJob(klcService) {
            const { jobId, projectName, projectVersion, startTime } = this.userStoriesGeneration;
            
            if (!jobId) return;

            // Check 10-minute timeout
            const elapsed = Date.now() - startTime;
            if (elapsed > 600000) {
                this.stopPolling();
                this.$store.commit('clearUserStoriesGeneration');
                return;
            }

            try {
                const result = await klcService.checkUserStoriesJobStatus(
                    projectName,
                    projectVersion,
                    jobId
                );

                if (result.success && result.data) {
                    this.$store.commit('updateUserStoriesStatus', result.data);

                    if (result.data.status === 'completed' || result.data.status === 'failed') {
                        // Clear generation state first
                        this.$store.commit('clearUserStoriesGeneration');
                        
                        // Notify DocumentationView
                        this.$store.commit('setUserStoriesReady', result.data.status);
                        
                        // Track completion
                        if (!this.pendingCompletions.includes('user-stories')) {
                            this.pendingCompletions.push('user-stories');
                        }
                        
                        // Check if all generating components are now complete
                        const othersStillGenerating = this.documentationGeneration.isGenerating || this.lineageGeneration.isGenerating;
                        if (!othersStillGenerating && this.currentTab !== 'documentation') {
                            this.completionStatus = result.data.status;
                            this.lastCompletedType = this.pendingCompletions.length > 1 ? [...this.pendingCompletions] : this.pendingCompletions[0];
                            this.pendingCompletions = [];
                            this.startAutoHideTimer();
                        }
                    }
                }
            } catch (error) {
                console.error('Error checking user stories job status:', error);
            }
        },
        async checkLineageJob(klcService) {
            const { jobId, projectName, projectVersion, startTime } = this.lineageGeneration;
            
            if (!jobId) return;

            // Check 10-minute timeout
            const elapsed = Date.now() - startTime;
            if (elapsed > 600000) {
                this.stopPolling();
                this.$store.commit('clearLineageGeneration');
                return;
            }

            try {
                const result = await klcService.checkLineageJobStatus(
                    projectName,
                    projectVersion,
                    jobId
                );

                if (result.success && result.data) {
                    this.$store.commit('updateLineageStatus', result.data);

                    if (result.data.status === 'completed' || result.data.status === 'failed') {
                        // Clear generation state first
                        this.$store.commit('clearLineageGeneration');
                        
                        // Notify DocumentationView
                        this.$store.commit('setLineageReady', result.data.status);
                        
                        // Track completion
                        if (!this.pendingCompletions.includes('lineage')) {
                            this.pendingCompletions.push('lineage');
                        }
                        
                        // Check if all generating components are now complete
                        const othersStillGenerating = this.documentationGeneration.isGenerating || this.userStoriesGeneration.isGenerating;
                        if (!othersStillGenerating && this.currentTab !== 'documentation') {
                            this.completionStatus = result.data.status;
                            this.lastCompletedType = this.pendingCompletions.length > 1 ? [...this.pendingCompletions] : this.pendingCompletions[0];
                            this.pendingCompletions = [];
                            this.startAutoHideTimer();
                        }
                    }
                }
            } catch (error) {
                console.error('Error checking lineage job status:', error);
            }
        }
    },
    watch: {
        isGenerating(newVal, oldVal) {
            if (newVal && !oldVal) {
                // Generation started
                this.dismissed = false;
                this.completionStatus = null;
                this.pendingCompletions = [];
                this.startPolling();
            } else if (!newVal && oldVal) {
                // Generation stopped
                this.stopPolling();
            }
        },
        projectName() {
            // Reset indicator state when project changes
            this.dismissed = true;
            this.completionStatus = null;
            this.lastCompletedType = null;
            this.pendingCompletions = [];
            this.fadeOut = false;
            this.stopPolling();
            this.clearAutoHideTimeout();
        }
    },
    mounted() {
        // Start polling if generation already in progress
        if (this.isGenerating) {
            this.startPolling();
        }
    },
    beforeUnmount() {
        // Clean up event listeners
        document.removeEventListener('mousemove', this.onDrag);
        document.removeEventListener('mouseup', this.stopDrag);
        this.stopPolling();
        this.clearAutoHideTimeout();
    }
};
</script>

<style lang="scss" scoped>
.status-indicator {
    position: fixed;
    bottom: 60px;
    left: 25px;
    z-index: 2200;
    min-width: 300px;
    cursor: pointer;
    transition: box-shadow 0.3s ease, opacity 0.5s ease;
    user-select: none;
    opacity: 1;
}

.status-indicator:hover {
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.2) !important;
}

.status-indicator.completed {
    border: 2px solid #4caf50;
}

.status-indicator.failed {
    border: 2px solid #f44336;
}

.status-indicator.fade-out {
    opacity: 0;
    pointer-events: none;
}

.drag-handle {
    cursor: grab;
    opacity: 0.5;
}

.drag-handle:active {
    cursor: grabbing;
}
</style>
