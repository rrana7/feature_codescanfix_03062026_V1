<template>
<div class="input-area" :class="{ 'input-dark': !isLightTheme, 'input-light': isLightTheme }">
    <!-- Suggested Prompts -->
    <div v-if="suggestedPrompts.length > 0" class="suggested-prompts mb-4">
        <div class="text-caption mb-2 suggested-label">
            <v-icon size="small" class="mr-1">mdi-lightbulb-outline</v-icon>
            Suggested questions:
        </div>

        <div class="d-flex flex-row gap-2">
            <v-tooltip v-for="(prompt, index) in suggestedPrompts" :key="index" location="top" z-index="2401">
                <template v-slot:activator="{ props }">
                    <v-chip v-bind="props" :color="primaryColor" variant="tonal" size="small" @click="$emit('selectPrompt', prompt.text)" :disabled="isLoading" class="suggested-prompt-chip">
                        <span class="chip-text">{{ prompt.text }}</span>
                    </v-chip>
                </template>
                <span>{{ prompt.text }}</span>
            </v-tooltip>
        </div>
    </div>

    <!-- File attachment indicators -->
    <div v-if="attachedFiles.length > 0" class="file-indicator mb-2">
        <v-chip v-for="(file, index) in attachedFiles" :key="index" variant="outlined" closable @click:close="$emit('removeFile', index)" class="mr-2 mb-1 file-chip">
            <v-icon left>mdi-paperclip</v-icon>
            {{ file.fileName }}
        </v-chip>
    </div>

    <div class="d-flex align-center mb-2">
        <v-tooltip text="Attach File" location="top" z-index="2401">
            <template v-slot:activator="{ props }">
                <v-btn v-bind="props" icon variant="flat" class="mr-2 attachment-btn" @click="$refs.fileInput.click()" :disabled="isUploading || isLoading">
                    <v-icon>mdi-paperclip</v-icon>
                </v-btn>
            </template>
        </v-tooltip>
        <input ref="fileInput" type="file" multiple style="display: none" accept=".txt,.csv,.docx,.json,.xlsx" @change="handleFileChange" />
        <v-textarea v-model="localUserInput" :placeholder="attachedFiles.length > 0 ? 'Type your message about the attached file(s)...' : 'Type your question...'" variant="outlined" density="comfortable" @keydown.enter="handleEnterKey" :disabled="isLoading" hide-details clearable auto-grow rows="1" max-rows="5" class="chat-input">
            <template v-slot:append>
                <v-tooltip text="Send Message" location="top" z-index="2401">
                    <template v-slot:activator="{ props }">
                        <v-btn v-bind="props" icon variant="flat" @click="sendMessage" :loading="isLoading" :disabled="isLoading || !(localUserInput || '').trim()" class="send-btn">
                            <v-icon>mdi-send</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </template>
        </v-textarea>
    </div>
</div>
</template>

<script>
export default {
    name: "ChatInput",
    props: {
        userInput: {
            type: String,
            default: ""
        },
        isLoading: {
            type: Boolean,
            default: false
        },
        isUploading: {
            type: Boolean,
            default: false
        },
        isLightTheme: {
            type: Boolean,
            default: true
        },
        suggestedPrompts: {
            type: Array,
            default: () => []
        },
        attachedFiles: {
            type: Array,
            default: () => []
        }
    },
    emits: ['sendMessage', 'uploadFile', 'removeFile', 'selectPrompt', 'update:userInput'],
    computed: {
        localUserInput: {
            get() {
                return this.userInput;
            },
            set(value) {
                this.$emit('update:userInput', value);
            }
        }
    },
    methods: {
        sendMessage() {
            if ((this.localUserInput || '').trim()) {
                this.$emit('sendMessage', this.localUserInput);
            }
        },
        handleEnterKey(event) {
            // If Shift+Enter, allow default behavior (new line)
            if (event.shiftKey) {
                return;
            }
            
            // If just Enter without Shift, send message
            event.preventDefault();
            this.sendMessage();
        },
        handleFileChange(event) {
            this.$emit('uploadFile', event.target.files);
            // Reset input to allow re-uploading same file
            event.target.value = '';
        }
    }
};
</script>

<style lang="scss" scoped>
.input-light {
    ::v-deep(.chat-input) {
        .v-field__input {
            color: #424242;
        }

        input::placeholder {
            color: #9e9e9e;
        }
    }

    .attachment-btn,
    .send-btn {
        color: #424242 !important;
        background-color: #f5f5f5 !important;

        &:disabled {
            color: #bdbdbd !important;
            background-color: #fafafa !important;
        }
    }
}

.input-dark {
    ::v-deep(.chat-input) {
        .v-field__input {
            color: #f5f5f5;
        }

        input::placeholder {
            color: #9e9e9e;
        }
    }

    .attachment-btn,
    .send-btn {
        color: #e0e0e0 !important;
        background-color: #333333 !important;

        &:disabled {
            color: #757575 !important;
            background-color: #2a2a2a !important;
        }
    }
}

.suggested-prompts {
    .d-flex.flex-row {
        gap: 12px;
    }

    .suggested-prompt-chip {
        cursor: pointer;
        transition: all 0.2s ease;
        max-width: 350px;

        ::v-deep(.v-chip__content) {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            max-width: 100%;
        }

        .chip-text {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            display: inline-block;
            max-width: 100%;
            vertical-align: middle;
        }

        &:hover {
            transform: translateY(-2px);
        }
    }
}

.input-light .suggested-prompts .suggested-label {
    color: #9e9e9e !important;
    
    .v-icon {
        color: #9e9e9e !important;
    }
}

.input-dark .suggested-prompts .suggested-label {
    color: #757575 !important;
    
    .v-icon {
        color: #757575 !important;
    }
}

.file-indicator {
    display: flex;
    flex-wrap: wrap;
}
</style>
