<template>
    <div class="thinking-steps" :class="{ 'light-theme': isLightTheme }">
        <div v-if="hasActiveSteps" class="message-header mb-1">
            <span class="thinking-text">Assistant is thinking{{ '.'.repeat(thinkingDots) }}</span>
        </div>
        <div 
            v-for="(step, index) in steps" 
            :key="index" 
            :class="['thinking-step', `step-${step.status}`]"
        >
            <div class="step-header">
                <!-- Show tool icon immediately for tools, no icon for tokens -->
                <v-icon 
                    v-if="step.type === 'tool'"
                    :class="['step-icon', { 'icon-active': step.status === 'active' }]"
                    :color="isLightTheme ? 'grey' : '#e0e0e0'"
                    size="small"
                >
                    {{ step.icon }}
                </v-icon>
                
                <div class="step-content">
                    <!-- Tool step -->
                    <div v-if="step.type === 'tool'" class="step-label">
                        <span class="step-text">{{ step.label }}</span>
                        <v-icon 
                            v-if="step.status === 'active'" 
                            class="step-spinner"
                            size="small"
                        >
                            mdi-loading
                        </v-icon>
                        <v-icon 
                            v-else-if="step.status === 'complete'" 
                            size="small"
                            color="success"
                        >
                            mdi-check-circle
                        </v-icon>
                    </div>
                    
                    <!-- Token step -->
                    <div v-else-if="step.type === 'token'" class="step-token">
                        <div 
                            :class="['token-content', { 'token-active': isLatestMessage(index) && hasActiveSteps }]"
                            v-html="renderMarkdown(step.content || 'Generating response...')"
                        ></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import { marked } from 'marked';

export default {
    name: 'ThinkingSteps',
    props: {
        steps: {
            type: Array,
            required: true,
            default: () => []
        },
        isLightTheme: {
            type: Boolean,
            default: true
        },
        thinkingDots: {
            type: Number,
            default: 1
        }
    },
    computed: {
        hasActiveSteps() {
            // Only show "thinking" indicator when there are steps with active status
            return this.steps.some(step => step.status === 'active');
        },
        isLatestMessage() {
            return (index) => {
                // Find the last message that is either a token or a tool
                for (let i = this.steps.length - 1; i >= 0; i--) {
                    if (this.steps[i].type === 'token' || this.steps[i].type === 'tool') {
                        return i === index && this.steps[i].type === 'token';
                    }
                }
                return false;
            };
        }
    },
    methods: {
        renderMarkdown(content) {
            if (!content) return '';
            
            // Use marked to parse full markdown (including block elements like headers)
            const html = marked.parse(content);
            
            return html;
        }
    }
};
</script>

<style lang="scss" scoped>
.thinking-steps {
    /* No background or border - just the steps */
    animation: fadeInSlide 0.3s ease-in-out;
    width: 100%;
}

.thinking-text {
    font-style: italic;
    font-size: 0.875rem;
}

.thinking-steps.light-theme .thinking-text {
    color: rgba(66, 66, 66, 0.6);
}

.thinking-steps:not(.light-theme) .thinking-text {
    color: rgba(224, 224, 224, 0.6);
}

@keyframes fadeInSlide {
    from {
        opacity: 0;
        transform: translateY(-10px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.thinking-step {
    margin-bottom: 8px;
    transition: all 0.3s ease;
    width: 100%;
    
    &:last-child {
        margin-bottom: 0;
    }
    
    &.step-active {
        opacity: 1;
    }
    
    &.step-complete {
        opacity: 0.6;
    }
}

.step-header {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: 100%;
}

.step-icon {
    margin-top: 2px;
    flex-shrink: 0;
    
    &.icon-active {
        animation: pulse 2s ease-in-out infinite;
    }
}

@keyframes pulse {
    0%, 100% {
        opacity: 1;
        transform: scale(1);
    }
    50% {
        opacity: 0.7;
        transform: scale(1.1);
    }
}

.step-content {
    flex: 1;
    min-width: 0;
    display: flex;
    justify-content: flex-start;
}

.step-label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.8125rem;
    font-weight: 500;
    width: 100%;
}

.step-text {
    flex: 1;
    text-align: left;
}

/* Dark mode text color for step text */
.thinking-steps:not(.light-theme) .step-text {
    color: #e0e0e0;
}

.step-spinner {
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

.step-token {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    font-size: 0.75rem;
    width: 100%;
}

/* Dark mode token color */
.thinking-steps:not(.light-theme) .step-token {
    color: #e0e0e0;
}

/* Light mode token color */
.thinking-steps.light-theme .step-token {
    color: rgba(0, 0, 0, 0.6);
}

.token-content {
    flex: 1;
    white-space: pre-wrap;
    word-wrap: break-word;
    line-height: 1.3;
    text-align: left;
    
    /* Remove forced italic - let markdown control formatting */
    &:not(.token-active) {
        opacity: 0.8;
    }
    
    &.token-active {
        opacity: 1;
    }
    
    /* Markdown formatting takes precedence */
    :deep(strong) {
        font-weight: 700;
    }
    
    :deep(em) {
        font-style: italic;
    }
    
    :deep(code) {
        font-family: 'Courier New', monospace;
        background-color: rgba(128, 128, 128, 0.1);
        padding: 2px 4px;
        border-radius: 3px;
    }
    
    /* Markdown block elements - remove all spacing */
    :deep(h1), :deep(h2), :deep(h3), :deep(h4), :deep(h5), :deep(h6) {
        margin: 0;
        padding: 0;
        font-weight: 600;
        line-height: 1;
        display: block;
        margin-top: 0.5em;
        margin-bottom: -1.75em;
    }
    
    :deep(h1) { font-size: 1.2em; }
    :deep(h2) { font-size: 1.1em; }
    :deep(h3) { font-size: 1.05em; }
    
    :deep(p) {
        margin: 0;
        padding: 0;
        display: inline;
    }
    
    :deep(ul), :deep(ol) {
        margin: 0;
        padding-left: 1.5em;
        display: inline;
    }
    
    :deep(li) {
        margin: 0;
        padding: 0;
        display: inline;
    }
}
</style>
