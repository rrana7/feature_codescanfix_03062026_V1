<template>
<div>
    <!-- Floating Action Button -->
    <v-btn v-if="projectName && !isOpen && !isHomePage" class="chatbot-fab" :class="{ 'ai-thinking': isAIThinking }" :color="primaryColor" size="x-large" icon elevation="8" @click="isOpen = !isOpen">
      <v-icon size="large">{{ isAIThinking ? 'mdi-loading' : 'mdi-robot-outline' }}</v-icon>
    </v-btn>

    <!-- Chat Slide-out Panel -->
    <transition name="slide-right">
        <v-card v-show="isOpen" class="chatbot-container chatbot-panel" :style="{ width: panelWidth + 'vw' }">
            <!-- Resize Handle -->
            <div class="resize-handle" @mousedown="startResize"></div>
            
            <div class="chatbot-header pa-4" :class="{ 'header-dark': !isLightTheme, 'header-light': isLightTheme }">
                <div class="d-flex align-center justify-space-between">
                    <div>
                        <h2 class="text-h5">Assistant</h2>
                        <p class="text-body-2 text-medium-emphasis mt-1">
                            Ask questions and get AI-powered responses to help you with your tasks.
                        </p>
                    </div>
                    <div class="d-flex align-center gap-2">
                        <v-tooltip text="New Chat" location="bottom" z-index="2401">
                            <template v-slot:activator="{ props }">
                                <v-btn v-bind="props" icon variant="text" @click="clearChat" :disabled="isAIThinking">
                                    <v-icon>mdi-chat-plus-outline</v-icon>
                                </v-btn>
                            </template>
                        </v-tooltip>
                        <v-tooltip text="Close" location="bottom" z-index="2401">
                            <template v-slot:activator="{ props }">
                                <v-btn v-bind="props" icon variant="text" @click="isOpen = false">
                                    <v-icon>mdi-close</v-icon>
                                </v-btn>
                            </template>
                        </v-tooltip>
                    </div>
                </div>
            </div>

            <!-- Chat Box Component -->
            <ChatBox ref="chatBox" />
        </v-card>
    </transition>
</div>
</template>

<script>
import ChatBox from './ChatBox.vue';

export default {
    name: "ChatBot",
    components: {
        ChatBox
    },
    data() {
        return {
            isOpen: false,
            panelWidth: 50,
            isResizing: false,
        };
    },
    methods: {
        startResize(e) {
            this.isResizing = true;
            document.addEventListener('mousemove', this.onResize);
            document.addEventListener('mouseup', this.stopResize);
            e.preventDefault();
        },
        onResize(e) {
            if (!this.isResizing) return;
            
            const windowWidth = window.innerWidth;
            const mouseX = e.clientX;
            const newWidth = ((windowWidth - mouseX) / windowWidth) * 100;
            
            // Constrain between 30% and 80%
            this.panelWidth = Math.min(80, Math.max(30, newWidth));
        },
        stopResize() {
            this.isResizing = false;
            document.removeEventListener('mousemove', this.onResize);
            document.removeEventListener('mouseup', this.stopResize);
        },
        clearChat() {
            this.$refs.chatBox.clearChatSession();
        }
    },
    computed: {
        projectName() {
            return this.$store.getters.getProjectDetails?.name;
        },
        isLightTheme() {
            return this.$vuetify.theme.global.name === 'light';
        },
        primaryColor() {
            return this.isLightTheme ? '#1867C0' : '#747070ff';
        },
        isAIThinking() {
            return this.$store.getters.getChatLoading;
        },
        isHomePage() {
            return this.$route.name === 'home';
        }
    },
    watch: {
        projectName(newProject, oldProject) {
            // Close chat and clear session when project changes
            if (oldProject && newProject !== oldProject) {
                this.isOpen = false;
                if (this.$refs.chatBox) {
                    this.$refs.chatBox.clearChatSession();
                }
            }
        }
    }
};
</script>

<style lang="scss" scoped>
.chatbot-fab {
    position: fixed !important;
    bottom: 24px;
    right: 24px;
    z-index: 2350;
}

.chatbot-fab.ai-thinking .v-icon {
    animation: spin 1s linear infinite;
}

@keyframes spin {
    0% {
        transform: rotate(0deg);
    }
    100% {
        transform: rotate(360deg);
    }
}

.chatbot-panel {
    position: fixed;
    right: 0;
    top: 80px;
    bottom: 80px;
    min-width: 400px;
    max-width: 80vw;
    height: auto;
    max-height: calc(100vh - 135px);
    z-index: 2400;
    box-shadow: -4px 0 16px rgba(0, 0, 0, 0.2);
    transition: width 0.3s ease-out;
}

.resize-handle {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 8px;
    cursor: ew-resize !important;
    z-index: 10;
}

// Slide-right transition
.slide-right-enter-active,
.slide-right-leave-active {
    transition: transform 0.3s ease-out;
}

.slide-right-enter-from {
    transform: translateX(100%);
}

.slide-right-enter-to {
    transform: translateX(0);
}

.slide-right-leave-from {
    transform: translateX(0);
}

.slide-right-leave-to {
    transform: translateX(100%);
}

.chatbot-container {
    height: 100%;
    border-radius: 8px 0 0 8px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.chatbot-header {
    flex-shrink: 0;
    border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.header-light {
    h2 {
        color: #424242 !important;
    }

    p {
        color: #616161 !important;
    }

    .v-btn {
        color: #424242 !important;
    }
}

.header-dark {
    h2 {
        color: #f5f5f5 !important;
    }

    p {
        color: #e0e0e0 !important;
    }

    .v-btn {
        color: #ffffff !important;
    }
}
</style>
