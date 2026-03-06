<template>
    <v-dialog :modelValue="modelValue" @update:modelValue="$emit('update:modelValue', $event)" max-width="700" scrollable>
        <v-card>
            <v-card-title class="d-flex align-center">
                <v-icon class="mr-2" color="deep-purple">mdi-brain</v-icon>
                Agent Thinking Process
            </v-card-title>
            <v-card-subtitle v-if="personaName" class="pb-0">
                Persona: <strong>{{ personaName }}</strong>
            </v-card-subtitle>
            <v-divider class="mt-3"></v-divider>
            <v-card-text class="thinking-dialog-body">
                <div v-if="steps.length === 0" class="text-center text-grey pa-8">
                    <v-icon size="48" color="grey-lighten-1">mdi-thought-bubble-outline</v-icon>
                    <p class="mt-2">No thinking steps recorded for this execution.</p>
                </div>

                <div v-else class="thinking-timeline">
                    <div
                        v-for="(step, index) in steps"
                        :key="index"
                        :class="['thinking-step', `step-type-${step.type === 'tool_start' ? 'tool' : 'token'}`]"
                    >
                        <!-- Step number badge -->
                        <div class="step-number-badge">
                            {{ index + 1 }}
                        </div>

                        <!-- Tool step -->
                        <div v-if="step.type === 'tool_start'" class="step-body">
                            <div class="d-flex align-center ga-2 mb-1">
                                <v-icon size="small" :color="iconColor">{{ getIcon(step.tool) }}</v-icon>
                                <span class="step-label font-weight-medium">{{ getLabel(step.tool) }}</span>
                                <v-icon size="small" color="success" class="ml-auto">mdi-check-circle</v-icon>
                            </div>
                            <div v-if="step.args && hasVisibleArgs(step.args)" class="step-args mt-1">
                                <v-btn
                                    variant="text"
                                    density="compact"
                                    size="x-small"
                                    class="text-none pa-0"
                                    @click="toggleArgs(index)"
                                >
                                    <v-icon size="x-small" class="mr-1">{{ expandedArgs[index] ? 'mdi-chevron-up' : 'mdi-chevron-down' }}</v-icon>
                                    {{ expandedArgs[index] ? 'Hide' : 'Show' }} parameters
                                </v-btn>
                                <div v-if="expandedArgs[index]" class="args-content mt-1">
                                    <div v-for="(value, key) in step.args" :key="key" class="arg-row">
                                        <span class="arg-key">{{ key }}:</span>
                                        <span class="arg-value">{{ formatArgValue(value) }}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Token (reasoning) step -->
                        <div v-else-if="step.type === 'token'" class="step-body">
                            <div class="d-flex align-center ga-2 mb-1">
                                <v-icon size="small" :color="iconColor">mdi-text</v-icon>
                                <span class="step-label text-caption font-weight-medium" style="opacity: 0.7;">Agent Reasoning</span>
                            </div>
                            <div class="token-text" v-html="renderMarkdown(step.content)"></div>
                        </div>
                    </div>
                </div>
            </v-card-text>
            <v-divider></v-divider>
            <v-card-actions>
                <div class="text-caption text-grey ml-2">{{ steps.length }} step{{ steps.length !== 1 ? 's' : '' }}</div>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="$emit('update:modelValue', false)">Close</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
import { marked } from 'marked';
import { getToolIcon, getToolLabel } from '@/js/agentToolMappings';

export default {
    name: 'AgentThinkingDialog',
    props: {
        modelValue: {
            type: Boolean,
            default: false
        },
        steps: {
            type: Array,
            default: () => []
        },
        personaName: {
            type: String,
            default: ''
        }
    },
    emits: ['update:modelValue'],
    data() {
        return {
            expandedArgs: {}
        };
    },
    computed: {
        iconColor() {
            return this.$vuetify.theme.current.dark ? '#e0e0e0' : 'grey';
        }
    },
    watch: {
        modelValue(val) {
            if (!val) {
                // Reset expanded args when dialog closes
                this.expandedArgs = {};
            }
        }
    },
    methods: {
        getIcon(toolName) {
            return getToolIcon(toolName);
        },
        getLabel(toolName) {
            return getToolLabel(toolName);
        },
        toggleArgs(index) {
            this.expandedArgs = { ...this.expandedArgs, [index]: !this.expandedArgs[index] };
        },
        hasVisibleArgs(args) {
            return args && Object.keys(args).length > 0;
        },
        formatArgValue(value) {
            if (value === null || value === undefined) return '—';
            if (typeof value === 'object') return JSON.stringify(value, null, 2);
            return String(value);
        },
        renderMarkdown(content) {
            if (!content) return '';
            return marked.parse(content);
        }
    }
};
</script>

<style lang="scss" scoped>
.thinking-dialog-body {
    max-height: 500px;
    overflow-y: auto;
}

.thinking-timeline {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.thinking-step {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.06);
    transition: background-color 0.15s ease;
}

.v-theme--dark .thinking-step {
    border-color: rgba(255, 255, 255, 0.06);
}

.step-type-tool {
    background: rgba(103, 58, 183, 0.03);
}

.v-theme--dark .step-type-tool {
    background: rgba(103, 58, 183, 0.06);
}

.step-type-token {
    background: rgba(0, 0, 0, 0.02);
}

.v-theme--dark .step-type-token {
    background: rgba(255, 255, 255, 0.02);
}

.step-number-badge {
    width: 24px;
    height: 24px;
    min-width: 24px;
    border-radius: 50%;
    background: rgba(103, 58, 183, 0.12);
    color: rgb(103, 58, 183);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.7rem;
    font-weight: 600;
    margin-top: 2px;
}

.v-theme--dark .step-number-badge {
    background: rgba(186, 146, 255, 0.15);
    color: rgb(186, 146, 255);
}

.step-body {
    flex: 1;
    min-width: 0;
}

.step-label {
    font-size: 0.8125rem;
}

.step-args {
    font-size: 0.75rem;
}

.args-content {
    background: rgba(0, 0, 0, 0.03);
    border-radius: 4px;
    padding: 6px 8px;
    font-family: monospace;
    font-size: 0.7rem;
    line-height: 1.5;
    max-height: 150px;
    overflow-y: auto;
}

.v-theme--dark .args-content {
    background: rgba(255, 255, 255, 0.04);
}

.arg-row {
    display: flex;
    gap: 6px;
    word-break: break-word;
}

.arg-key {
    color: rgb(103, 58, 183);
    font-weight: 600;
    white-space: nowrap;
}

.v-theme--dark .arg-key {
    color: rgb(186, 146, 255);
}

.arg-value {
    opacity: 0.8;
    white-space: pre-wrap;
}

.token-text {
    font-size: 0.8rem;
    line-height: 1.5;
    opacity: 0.75;
    white-space: pre-wrap;
    word-wrap: break-word;
}

.token-text :deep(p) {
    margin: 0;
}

.token-text :deep(code) {
    font-family: monospace;
    background-color: rgba(128, 128, 128, 0.1);
    padding: 1px 4px;
    border-radius: 3px;
    font-size: 0.75rem;
}

.token-text :deep(strong) {
    font-weight: 600;
}
</style>
