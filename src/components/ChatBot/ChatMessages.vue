<template>
<div class="chat-container mb-3" ref="chatContainer" :class="{ 'chat-dark': !isLightTheme, 'chat-light': isLightTheme }">
    <!-- Show all existing messages -->
    <ChatMessage v-for="(message, index) in messages" :key="index" :message="message" :isLightTheme="isLightTheme" :groupedChanges="getGroupedChangesForMessage(message)" @acceptChange="handleAcceptChange(index, $event)" @declineChange="handleDeclineChange(index, $event)" @acceptAll="$emit('acceptAll', index)" @declineAll="$emit('declineAll', index)" />

    <!-- Show thinking steps as separate bubble -->
    <div v-if="hasActiveThinkingSteps" class="message-wrapper mb-4 ai-message" :class="isLightTheme ? 'light-theme' : 'dark-theme'">
        <div style="display: flex; flex-direction: column; align-items: stretch; width: 100%;">
            <div class="text-caption mb-1" :style="{ color: isLightTheme ? '#9e9e9e' : '#757575' }">
                {{ formatTimestamp(new Date()) }}
            </div>
            <v-card variant="flat" :class="['pa-3', isLightTheme ? 'ai-card-light' : 'ai-card-dark']" style="width: 100%;">
                <ThinkingSteps 
                    :steps="activeThinkingSteps"
                    :isLightTheme="isLightTheme"
                    :thinkingDots="thinkingDots"
                />
            </v-card>
        </div>
    </div>

    <!-- Show thinking message (only when no thinking steps) -->
    <div v-else-if="isLoading" class="message-wrapper mb-4 ai-message" :class="isLightTheme ? 'light-theme' : 'dark-theme'">
        <div style="display: flex; flex-direction: column; align-items: flex-start; width: 100%;">
            <div class="text-caption mb-1" :style="{ color: isLightTheme ? '#9e9e9e' : '#757575' }">
                {{ formatTimestamp(new Date()) }}
            </div>
            <v-card variant="flat" :class="['pa-2', isLightTheme ? 'ai-card-light' : 'ai-card-dark']">
                <div class="message-content">
                    <span class="thinking-text">Assistant is thinking{{ '.'.repeat(thinkingDots) }}</span>
                </div>
            </v-card>
        </div>
    </div>
</div>
</template>

<script>
import ChatMessage from './ChatMessage.vue';
import ThinkingSteps from './ThinkingSteps.vue';

export default {
    name: "ChatMessages",
    components: {
        ChatMessage,
        ThinkingSteps
    },
    computed: {
        activeThinkingSteps() {
            // Get thinking steps from the last message if it's streaming
            const lastMessage = this.messages[this.messages.length - 1];
            if (lastMessage && lastMessage.isStreaming && lastMessage.thinkingSteps) {
                return lastMessage.thinkingSteps;
            }
            return [];
        },
        hasActiveThinkingSteps() {
            return this.activeThinkingSteps.length > 0;
        }
    },
    props: {
        messages: {
            type: Array,
            required: true
        },
        isLoading: {
            type: Boolean,
            default: false
        },
        isLightTheme: {
            type: Boolean,
            default: true
        },
        thinkingDots: {
            type: Number,
            default: 1
        },
        getGroupedChanges: {
            type: Function,
            required: true
        }
    },
    emits: ['acceptChange', 'declineChange', 'acceptAll', 'declineAll'],
    methods: {
        formatTimestamp(timestamp) {
            const date = new Date(timestamp);
            const options = {
                weekday: 'short',
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
                second: '2-digit',
                hour12: true
            };
            return date.toLocaleString('en-US', options);
        },
        getGroupedChangesForMessage(message) {
            if (!message.changes) return [];
            return this.getGroupedChanges(message.changes, message.groupStatuses || {}, message.edges || []);
        },
        handleAcceptChange(messageIndex, data) {
            this.$emit('acceptChange', {
                messageIndex,
                ...data
            });
        },
        handleDeclineChange(messageIndex, data) {
            this.$emit('declineChange', {
                messageIndex,
                ...data
            });
        },
        scrollToBottom() {
            this.$nextTick(() => {
                if (this.$refs.chatContainer) {
                    this.$refs.chatContainer.scrollTop = this.$refs.chatContainer.scrollHeight;
                }
            });
        }
    },
    watch: {
        messages: {
            handler() {
                this.scrollToBottom();
            },
            deep: true
        }
    }
};
</script>

<style lang="scss" scoped>
.chat-container {
    flex: 1;
    overflow-y: auto;
    border: 1px solid #e0e0e0;
    border-radius: 4px;
    padding: 16px;
    max-height: calc(100vh - 400px);
}

.chat-light {
    background-color: #ffffff;
}

.chat-dark {
    background-color: #2a2a2a;
    border-color: #404040;
}

.message-wrapper {
    &.user-message {
        margin-left: auto;
        max-width: 66.67%;
    }

    &.ai-message {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        width: 100%;
        padding-top: 16px;
    }
}

.thinking-text {
    font-style: italic;
    font-size: 0.875rem;
}

.ai-card-light .thinking-text {
    color: rgba(66, 66, 66, 0.6);
}

.ai-card-dark .thinking-text {
    color: rgba(224, 224, 224, 0.6);
}

.ai-card-light {
    background-color: #ffffff;
    color: #424242;
    border-radius: 0;
    border: none;
    min-width: 100px;
}

.ai-card-dark {
    background-color: #2a2a2a;
    color: #e0e0e0;
    border-radius: 0;
    border: none;
    min-width: 100px;
}

.mb-1 {
    margin-bottom: 1px !important;
}
</style>
