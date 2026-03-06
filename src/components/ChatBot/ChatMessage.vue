<template>
<div :class="messageWrapperClasses" v-if="!message.isStreaming">
    <div v-if="message.timestamp" class="message-timestamp mb-1">
        {{ formatTimestamp(message.timestamp) }}
    </div>
    <v-card variant="flat" :class="messageCardClasses" class="pa-3">
        <!-- Show thinking steps if they exist (collapsed by default) -->
        <div v-if="message.type === 'assistant' && message.thinkingSteps && message.thinkingSteps.length > 0" class="thinking-steps-section mb-2">
            <v-expansion-panels variant="accordion" class="thinking-steps-panel">
                <v-expansion-panel>
                    <v-expansion-panel-title class="thinking-steps-header">
                        <v-icon size="small" class="mr-2">mdi-brain</v-icon>
                        <span class="text-body-2 font-weight-bold">View thinking process ({{ toolStepCount }} {{ toolStepCount === 1 ? 'step' : 'steps' }})</span>
                    </v-expansion-panel-title>
                    <v-expansion-panel-text>
                        <ThinkingSteps 
                            :steps="message.thinkingSteps"
                            :isLightTheme="isLightTheme"
                        />
                    </v-expansion-panel-text>
                </v-expansion-panel>
            </v-expansion-panels>
        </div>

        <div class="message-content">
            <!-- Regular AI response with Markdown rendering (not shown when streaming with thinking steps) -->
            <div v-if="message.type === 'assistant' && (!message.changes || message.changes.length === 0) && message.content">
                <!-- Render markdown segments with Monaco editors interspersed -->
                <template v-for="(segment, index) in contentSegments" :key="`segment-${index}`">
                    <div v-if="segment.type === 'markdown'" class="markdown-content" v-html="segment.content"></div>
                    <div v-else-if="segment.type === 'code'" class="code-block-monaco mt-2 mb-2">
                        <MonacoEditor 
                            :value="segment.code" 
                            :language="segment.language" 
                            :options="getMonacoOptions()" 
                            style="height: 200px; width: 100%" 
                        />
                    </div>
                </template>
            </div>

            <!-- Change suggestion response -->
            <div v-else-if="message.type === 'assistant' && message.changes && message.changes.length > 0">
                <div class="mb-3">
                    <div class="markdown-content" v-html="renderMarkdown(message.content)"></div>
                </div>

                <SuggestedChanges :changes="message.changes" :isLightTheme="isLightTheme" :breakdownSteps="message.breakdownSteps" :groupStatuses="message.groupStatuses" :edges="message.edges" :allChangesProcessed="message.allChangesProcessed" :isProcessingBulk="message.isProcessingBulk" :groupedChanges="groupedChanges" @acceptChange="handleAcceptChange" @declineChange="handleDeclineChange" @acceptAll="$emit('acceptAll')" @declineAll="$emit('declineAll')" />
            </div>

            <!-- User message -->
            <div v-else>
                <pre class="user-message-text">{{ message.content }}</pre>
                
                <!-- File attachments (if any) -->
                <div v-if="message.attachments && message.attachments.length > 0" class="attachments-container mt-2">
                    <v-chip
                        v-for="(attachment, idx) in message.attachments"
                        :key="idx"
                        size="small"
                        variant="outlined"
                        class="attachment-chip mr-1 mb-1"
                        :prepend-icon="getFileIcon(attachment.fileType)"
                    >
                        {{ attachment.fileName }}
                    </v-chip>
                </div>
            </div>
        </div>
    </v-card>
</div>
</template>

<script>
import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Make all sanitized links open in a new tab
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
    }
});
import SuggestedChanges from './SuggestedChanges.vue';
import ThinkingSteps from './ThinkingSteps.vue';
import MonacoEditor from 'monaco-editor-vue3';

export default {
    name: "ChatMessage",
    components: {
        SuggestedChanges,
        ThinkingSteps,
        MonacoEditor
    },
    props: {
        message: {
            type: Object,
            required: true
        },
        isLightTheme: {
            type: Boolean,
            default: true
        },
        groupedChanges: {
            type: Array,
            default: () => []
        }
    },
    emits: ['acceptChange', 'declineChange', 'acceptAll', 'declineAll'],
    data() {
        return {
            contentSegments: []
        };
    },
    computed: {
        toolStepCount() {
            if (!this.message.thinkingSteps) {
                return 0;
            }
            return this.message.thinkingSteps.filter(step => step.type === 'tool').length;
        },
        messageWrapperClasses() {
            return [
                'message-wrapper',
                'mt-2',
                'mb-4',
                this.message.type === 'user' ? 'user-message' : 'ai-message',
                this.isLightTheme ? 'light-theme' : 'dark-theme'
            ];
        },
        messageCardClasses() {
            const classes = [];
            if (this.message.type === 'user') {
                classes.push(this.isLightTheme ? 'user-card-light' : 'user-card-dark');
            } else if (this.message.type === 'assistant') {
                classes.push(this.isLightTheme ? 'ai-card-light' : 'ai-card-dark');
            }
            return classes;
        }
    },
    watch: {
        'message.content': {
            handler() {
                if (this.message.type === 'assistant' && this.message.content) {
                    this.$nextTick(() => {
                        this.processMarkdownWithCodeBlocks();
                    });
                }
            },
            immediate: true
        }
    },
    mounted() {
        if (this.message.type === 'assistant' && this.message.content) {
            this.processMarkdownWithCodeBlocks();
        }
    },
    methods: {
        handleAcceptChange(data) {
            this.$emit('acceptChange', data);
        },
        handleDeclineChange(data) {
            this.$emit('declineChange', data);
        },
        getFileIcon(fileType) {
            const iconMap = {
                'document': 'mdi-file-document',
                'text': 'mdi-text-box',
                'table': 'mdi-table',
                'code': 'mdi-code-braces',
                'image': 'mdi-image',
                'file': 'mdi-file'
            };
            return iconMap[fileType] || 'mdi-file';
        },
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
        renderMarkdown(content) {
            // Handle empty or undefined content
            if (!content) return '';
            
            // Pre-process content to ensure bullets are on new lines and converted to markdown list syntax
            // Only process when • appears as a list marker (after newline or colon), not as an emoji
            let processedContent = content
                // Convert • bullets to markdown list markers only when they appear as list items
                .replace(/(\n|^)•\s*/gm, '$1- ')
                .replace(/:\s*\n•\s*/g, ':\n- ')
                // Clean up excessive newlines (more than 2)
                .replace(/\n{3,}/g, '\n\n');
            
            const rawHtml = marked.parse(processedContent);
            return DOMPurify.sanitize(rawHtml, {
                ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li', 'code', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a'],
                ALLOWED_ATTR: ['href', 'target', 'rel'],
                ADD_ATTR: ['target'],
                FORCE_BODY: true,
            });
        },
        processMarkdownWithCodeBlocks() {
            if (!this.message.content) return;

            const segments = [];
            const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g;
            let lastIndex = 0;
            let match;

            // Process content and split into markdown and code segments
            while ((match = codeBlockRegex.exec(this.message.content)) !== null) {
                // Add markdown segment before code block
                if (match.index > lastIndex) {
                    const markdownText = this.message.content.substring(lastIndex, match.index);
                    if (markdownText.trim()) {
                        segments.push({
                            type: 'markdown',
                            content: this.renderMarkdown(markdownText)
                        });
                    }
                }

                // Check if language is specified
                const language = match[1];
                const code = match[2];
                
                if (language) {
                    // Use Monaco editor for code with specified language
                    segments.push({
                        type: 'code',
                        language: language,
                        code: code
                    });
                } else {
                    // Check if content looks like a markdown table
                    const isTable = /\|.*\|/.test(code) && /[-]{3,}/.test(code);
                    
                    if (isTable) {
                        // Render as markdown table (without code block wrapper)
                        segments.push({
                            type: 'markdown',
                            content: this.renderMarkdown(code)
                        });
                    } else {
                        // Use markdown CSS styling for code without language
                        const codeMarkdown = '```\n' + code + '\n```';
                        segments.push({
                            type: 'markdown',
                            content: this.renderMarkdown(codeMarkdown)
                        });
                    }
                }

                lastIndex = match.index + match[0].length;
            }

            // Add remaining markdown after last code block
            if (lastIndex < this.message.content.length) {
                const markdownText = this.message.content.substring(lastIndex);
                if (markdownText.trim()) {
                    segments.push({
                        type: 'markdown',
                        content: this.renderMarkdown(markdownText)
                    });
                }
            }

            // If no code blocks found, render entire content as markdown
            if (segments.length === 0) {
                segments.push({
                    type: 'markdown',
                    content: this.renderMarkdown(this.message.content)
                });
            }

            this.contentSegments = segments;
        },
        getMonacoOptions() {
            return {
                theme: this.$vuetify.theme.name === "light" ? "vs" : "vs-dark",
                automaticLayout: true,
                fontSize: 12,
                readOnly: true, // Read-only for display
                minimap: { enabled: false }, // Disable minimap for small editors
                scrollBeyondLastLine: false,
                lineNumbers: "off", // Turn off line numbers for compact display
                folding: false, // Disable folding for small editors
                scrollbar: {
                    vertical: "auto",
                    horizontal: "auto",
                },
                suggest: { enabled: false }, // Disable suggestions
                parameterHints: { enabled: false },
                hover: { enabled: false },
                contextmenu: false, // Disable right-click menu
                wordWrap: "on", // Enable word wrap
                renderLineHighlight: "none", // Don't highlight current line
                selectionHighlight: false,
                occurrencesHighlight: false,
                renderWhitespace: "none",
                glyphMargin: false,
                lineDecorationsWidth: 0,
                lineNumbersMinChars: 0,
            };
        }
    }
};
</script>

<style lang="scss" scoped>
.message-wrapper {
    animation: fadeIn 0.3s ease-in-out;

    &.user-message {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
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

.message-timestamp {
    font-size: 0.75rem;
    color: #9e9e9e;
    padding: 0 8px;
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: translateY(10px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.response-text {
    white-space: pre-wrap;
    word-wrap: break-word;
    font-family: inherit;
    margin: 0;
    font-size: 0.875rem;
}

.user-message-text {
    white-space: pre-wrap;
    word-wrap: break-word;
    font-family: inherit;
    margin: 0;
    font-size: 0.875rem;
}

.message-content {
    font-size: 0.875rem;
}

.user-card-light {
    background-color: #1976d2;
    color: white;
    border-radius: 15px 15px 0 15px;
}

.user-card-dark {
    background-color: #1976d2;
    color: white;
    border-radius: 15px 15px 0 15px;
}

.ai-card-light {
    background-color: #ffffff;
    color: #424242;
    border-radius: 0;
    border: none;
}

.ai-card-dark {
    background-color: #2a2a2a;
    color: #e0e0e0;
    border-radius: 0;
    border: none;
}

.attachments-container {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.attachment-chip {
    border-color: rgba(255, 255, 255, 0.5) !important;
    color: white !important;
    font-size: 0.75rem;
}

.attachment-chip :deep(.v-chip__prepend) {
    margin-inline-end: 4px;
}

.thinking-steps-section {
    margin-top: 0px;
    margin-bottom: 16px;
}

.thinking-steps-panel {
    margin-top: 0px;
    background: transparent;
    margin-bottom: 16px;
}

.light-theme .thinking-steps-panel :deep(.v-expansion-panel) {
    background: rgba(0, 0, 0, 0.02);
    border-radius: 4px;
}

.dark-theme .thinking-steps-panel :deep(.v-expansion-panel) {
    background: rgba(255, 255, 255, 0.05);
    border-radius: 4px;
}

.thinking-steps-header {
    font-size: 0.75rem;
    min-height: 36px !important;
    padding: 8px 12px;
}

.thinking-steps-panel :deep(.v-expansion-panel-text__wrapper) {
    padding: 8px 12px;
}

.thinking-steps-panel :deep(.v-expansion-panel__shadow) {
    box-shadow: none !important;
}

.code-block-monaco {
    border-radius: 5px;
    overflow: hidden;
    border: 1px solid rgba(0, 0, 0, 0.1);
}

.dark-theme .code-block-monaco {
    border-color: rgba(255, 255, 255, 0.15);
}
</style>

<style lang="scss">
/* Unscoped styles for v-html rendered markdown content */
.markdown-content {
    word-wrap: break-word;
    font-family: inherit !important;
    font-size: 0.875rem !important;
    line-height: 1.5 !important;
}

.markdown-content > *:first-child {
    margin-top: 0 !important;
}

.markdown-content > *:last-child {
    margin-bottom: 4px !important;
}

.markdown-content h1,
.markdown-content h2,
.markdown-content h3,
.markdown-content h4,
.markdown-content h5,
.markdown-content h6 {
    margin-top: 1em !important;
    margin-bottom: 0.5em !important;
    font-weight: 600 !important;
    line-height: 1.5 !important;
    font-size: 0.875rem !important;
}

.markdown-content h1:first-child,
.markdown-content h2:first-child,
.markdown-content h3:first-child,
.markdown-content h4:first-child,
.markdown-content h5:first-child,
.markdown-content h6:first-child {
    margin-top: 0 !important;
}

.markdown-content p {
    margin-top: 0 !important;
    margin-bottom: 0.75em !important;
    font-size: 0.875rem !important;
    line-height: 1.5 !important;
}

.markdown-content ul,
.markdown-content ol {
    margin-top: 0 !important;
    margin-bottom: 0.75em !important;
    padding-left: 2.5em !important;
    margin-left: 0 !important;
    list-style-position: outside !important;
}

.markdown-content ul {
    list-style-type: disc !important;
}

.markdown-content ol {
    list-style-type: decimal !important;
}

.markdown-content li {
    margin-bottom: 0.35em !important;
    font-size: 0.875rem !important;
    padding-left: 0.5em !important;
    line-height: 1.25 !important;
}

.markdown-content li:last-child {
    margin-bottom: 0 !important;
}

.markdown-content li > ul,
.markdown-content li > ol {
    margin-top: 0.35em !important;
    margin-bottom: 0.25em !important;
}

.light-theme .markdown-content code {
    background-color: rgba(0, 0, 0, 0.05) !important;
    padding: 0.2em 0.4em !important;
    border-radius: 3px !important;
    font-family: 'Courier New', monospace !important;
    font-size: 0.875rem !important;
}

.light-theme .markdown-content pre {
    background-color: rgba(0, 0, 0, 0.05) !important;
    padding: 1em !important;
    border-radius: 5px !important;
    overflow-x: auto !important;
    margin-top: 0 !important;
    margin-bottom: 0.75em !important;
    line-height: 1.25 !important;
    max-width: 100% !important;
}

.light-theme .markdown-content pre code {
    background-color: transparent !important;
    padding: 0 !important;
    max-width: 100% !important;
    display: block !important;
    word-wrap: break-word !important;
    white-space: pre-wrap !important;
}

.dark-theme .markdown-content pre {
    background-color: rgba(255, 255, 255, 0.05) !important;
    padding: 1em !important;
    border-radius: 5px !important;
    overflow-x: auto !important;
    margin-top: 0 !important;
    margin-bottom: 0.75em !important;
    line-height: 1.25 !important;
    max-width: 100% !important;
}

.dark-theme .markdown-content pre code {
    background-color: transparent !important;
    padding: 0 !important;
    max-width: 100% !important;
    display: block !important;
    word-wrap: break-word !important;
    white-space: pre-wrap !important;
    color: #e0e0e0 !important;
}

.dark-theme .markdown-content code {
    background-color: rgba(255, 255, 255, 0.1) !important;
    color: #e0e0e0 !important;
    padding: 0.2em 0.4em !important;
    border-radius: 3px !important;
    font-family: 'Courier New', monospace !important;
    font-size: 0.875rem !important;
}

.markdown-content a {
    color: #1976d2 !important;
    text-decoration: underline !important;
    cursor: pointer !important;
    word-break: break-all !important;
}

.markdown-content a:hover {
    color: #1565c0 !important;
    text-decoration: underline !important;
}

.dark-theme .markdown-content a {
    color: #64b5f6 !important;
}

.dark-theme .markdown-content a:hover {
    color: #90caf9 !important;
}

.markdown-content blockquote {
    border-left: 3px solid rgba(0, 0, 0, 0.1) !important;
    padding-left: 1em !important;
    margin-left: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0.75em !important;
    color: rgba(0, 0, 0, 0.7) !important;
    font-size: 0.875rem !important;
    line-height: 1.5 !important;
    font-style: italic !important;
}

.markdown-content hr {
    border: none !important;
    border-top: 1px solid rgba(0, 0, 0, 0.1) !important;
    margin: 1em 0 !important;
}

.markdown-content strong,
.markdown-content b {
    font-weight: 700 !important;
    font-size: inherit !important;
}

.markdown-content table {
    border-collapse: collapse !important;
    width: 100% !important;
    margin-bottom: 0.75em !important;
    font-size: 0.875rem !important;
}

.markdown-content table th,
.markdown-content table td {
    border: 1px solid rgba(0, 0, 0, 0.1) !important;
    padding: 0.5em !important;
    text-align: left !important;
    line-height: 1.25 !important;
}

.markdown-content table th {
    background-color: rgba(0, 0, 0, 0.05) !important;
    font-weight: 600 !important;
}

.markdown-content table tr:nth-child(even) {
    background-color: rgba(0, 0, 0, 0.02) !important;
}

.tool-activity {
    display: flex;
    align-items: center;
    gap: 8px;
}

.tool-chip {
    font-size: 0.75rem !important;
    animation: fadeIn 0.3s ease-in-out;
}

.rotating-icon {
    animation: spin 1s linear infinite;
    margin-right: 4px;
}

@keyframes spin {
    0% {
        transform: rotate(0deg);
    }
    100% {
        transform: rotate(360deg);
    }
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: translateY(-5px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>
