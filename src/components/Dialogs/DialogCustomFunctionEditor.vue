<template>
<v-dialog v-model="isDialogOpen" persistent max-width="80%">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Edit Custom Function</span>
        </v-card-title>
        <v-card-subtitle class="mb-2">
            <span>Edit your custom function code below. The editor provides syntax highlighting and auto-completion for keywords.</span>
        </v-card-subtitle>
        <v-card-text>
            <v-label class="mb-2">
                Function Name<span class="mx-1 text-red">*</span>
            </v-label>
            <v-text-field label="" class="mt-2" v-model="functionName" :disabled="editMode === 'existing'" @input="filterTextField($event, 'functionName')" variant="outlined" clearable></v-text-field>
                
            <v-label class="mb-2">
                Function Code<span class="mx-1 text-red">*</span>
            </v-label>
            <div style="height: 500px; border: 1px solid #ccc;">
                <MonacoEditor :value="functionCode" @change="functionCode = $event" :options="dynamicEditorOptions" />
            </div>
            <v-alert class="mt-4 mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveDialog" :disabled="!functionCode">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import klcService from '@/klcService';
import { validateInputField } from '@/js/dataValidationFunctions';
import defaultCustomFunctionCode from '@/data/defaultCustomFunctionCode';

import * as monaco from 'monaco-editor';
import MonacoEditor from 'monaco-editor-vue3';

export default {
    name: 'DialogCustomFunctionEditor',
    components: {
        MonacoEditor
    },
    props: {
        nodeProps: {
            type: Object,
            required: true
        }
    },
    data() {
        return {
            defaultCustomFunctionCode,
            isDialogOpen: false,
            editMode: 'new',
            functionName: '',
            functionCode: '',
            existingFunctionNames: new Set(),
            showValidationAlert: false,
            validationAlertText: ''
        };
    },
    computed: {
        editorOptions() {
            return {
                // Basic settings
                language: this.nodeProps.functionType,  // Sets language for syntax highlighting
                theme: this.$vuetify.theme.global.name === 'light' ? 'vs' : 'vs-dark',  // Dynamic theme based on app theme
                automaticLayout: true,                  // Automatically adjusts layout when container size changes
                fontSize: 14,                           // Text size in pixels
                readOnly: false,                        // Allows editing of text
                
                // Layout and visibility
                minimap: { enabled: true },             // Shows miniature version of code on right side
                scrollBeyondLastLine: false,            // Prevents scrolling past the last line
                lineNumbers: 'on',                      // Shows line numbers on the left

                // Editor behavior
                tabSize: 4,                             // Number of spaces for each tab
                insertSpaces: true,                     // Uses spaces instead of tab characters
                folding: true,                          // Enables code folding/collapsing
                autoIndent: true,                       // Automatically indents new lines
                smoothScrolling: true,                  // Enables smooth scrolling animation
                
                // Disable problematic features
                links: false,                           // Disables clickable links in editor
                
                // Suggestions and hints
                suggestSelection: 'first',              // Automatically selects first suggestion
                parameterHints: { enabled: true },      // Shows hints for function parameters
                suggest: {
                    insertMode: 'insert',               // Inserts suggestion at cursor (vs replacing)
                    snippetsPreventQuickSuggestions: false,  // Allows suggestions within snippets
                    showWords: true,                    // Shows words from current file in suggestions
                    showSnippets: true,                 // Shows code snippets in suggestions
                    preview: true,                      // Shows preview of suggestion
                    previewMode: 'prefix',              // Shows suggestion preview before current text
                },
                
                // Suggestion triggers
                quickSuggestions: {
                    other: true,                        // Enables suggestions in general text
                    comments: true,                     // Enables suggestions in comments
                    strings: true                       // Enables suggestions in strings
                },
                suggestOnTriggerCharacters: true,       // Shows suggestions when typing trigger chars
                acceptSuggestionOnEnter: 'on',          // Accepts suggestion when pressing enter
                
                // Cursor and selection
                cursorBlinking: 'smooth',               // Smooth cursor fade in/out
                cursorSmoothCaretAnimation: true,       // Smooth cursor movement animation
                
                // Scrollbar
                scrollbar: {
                    vertical: 'visible',                // Always shows vertical scrollbar
                    horizontal: 'visible',              // Always shows horizontal scrollbar
                    useShadows: false                   // Disables scrollbar shadows
                },
                
                // Accessibility and readability
                lineHeight: 20,                         // Height of each line in pixels
                
                // Performance
                renderValidationDecorations: 'editable',  // Shows error decorations only on editable content
                hover: {
                    enabled: true,                      // Enables hover tooltips
                    delay: 300                          // Delay before showing tooltip (milliseconds)
                }
            };
        }
    },
    computed: {
        dynamicEditorOptions() {
            return {
                ...this.editorOptions,
                language: this.nodeProps.functionType,  // Sets language for syntax highlighting
                theme: this.$vuetify.theme.global.name === 'light' ? 'vs' : 'vs-dark'  // Dynamic theme based on current theme
            };
        }
    },
    computed: {
        dynamicEditorOptions() {
            return {
                ...this.editorOptions,
                language: this.nodeProps.functionType,  // Sets language for syntax highlighting
                theme: this.$vuetify.theme.global.name === 'light' ? 'vs' : 'vs-dark'  // Dynamic theme based on current theme
            };
        }
    },
    methods: {
        async openDialog(editMode) {
            this.editMode = editMode;
            this.functionName = this.nodeProps.functionName || '';
            this.showValidationAlert = false;
            this.validationAlertText = '';
            const projectName = this.$store.state.projectName;

            // If editing existing function, fetch its code
            if (editMode === 'existing' && this.functionName && this.nodeProps.functionType) {
                try {
                    const result = await klcService.getCustomFunction(
                        this.nodeProps.functionType,
                        this.functionName,
                        projectName
                    );
                    if (result.success) {
                        this.functionCode = result.data.code || '';
                    } else {
                        this.showValidationAlert = true;
                        this.validationAlertText = 'Failed to fetch function code';
                    }
                } catch (error) {
                    console.error('Error fetching function code:', error);
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Error fetching function code';
                }
            } else {
                // Get set of existing functions
                await this.getCustomFunctions();
                
                // Generate default function name
                let defaultName = 'new_function';
                let i = 1;

                // Increment if already taken
                while (this.existingFunctionNames.has(defaultName)) {
                    defaultName = `new_function_${++i}`;
                }

                // Set the default name
                this.functionName = defaultName;
                
                // Set default code stub
                const defaultCode = defaultCustomFunctionCode[this.nodeProps.functionType] || '';
                this.functionCode = defaultCode.replace('FUNCTION_NAME', defaultName);
            }

            // Open the dialog
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            // Validate inputs
            if (!this.functionName || !this.functionCode) {
                this.validationAlertText = 'Function name and code are required.';
                this.showValidationAlert = true;
                return;
            }

            // Confirm this function name is not already used
            if (this.existingFunctionNames.has(this.functionName)) {
                this.validationAlertText = 'Function with this name already exists.';
                this.showValidationAlert = true;
                return;
            }

            // Validate function name matches the function definition in code
            try {
                const functionRegex = /\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/;
                const match = this.functionCode.match(functionRegex);
                
                if (!match) {
                    this.validationAlertText = 'No function definition found in code.';
                    this.showValidationAlert = true;
                    return;
                }

                const codeDefinedFunctionName = match[1];
                if (codeDefinedFunctionName !== this.functionName) {
                    this.validationAlertText = `Function definition in code (${codeDefinedFunctionName}) must match the function name (${this.functionName}).`;
                    this.showValidationAlert = true;
                    return;
                }
            } catch (error) {
                console.error('Error validating function name:', error);
                this.validationAlertText = 'Error validating function name in code.';
                this.showValidationAlert = true;
                return;
            }

            try {
                const projectName = this.$store.state.projectName;

                const result = await klcService.saveCustomFunction(
                    this.nodeProps.functionType,
                    this.functionName,
                    this.functionCode,
                    projectName
                );

                if (result.success) {
                    // Update node properties
                    this.nodeProps.functionName = this.functionName;
                    this.isDialogOpen = false;

                    // Emit event to parent with relevant data
                    this.$emit('function-saved', {
                        functionName: this.functionName,
                        functionType: this.nodeProps.functionType
                    });
                    
                } else {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Failed to save function';
                }
            } catch (error) {
                console.error('Error saving function:', error);
                this.showValidationAlert = true;
                this.validationAlertText = 'Error saving function';
            }
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        },
        async getCustomFunctions() {
            try {
                if (this.nodeProps.functionType) {
                    const projectName = this.$store.state.projectName;
                    const result = await klcService.listCustomFunctions(this.nodeProps.functionType, projectName);
                    if (result.success) {
                        // Extract function names from the response data
                        this.existingFunctionNames = new Set(result.data.map(func => func.name));

                    } else {
                        console.error('Failed to fetch custom functions');
                        this.existingFunctionNames = new Set();
                    }
                }
            } catch (error) {
                console.error('Error fetching custom functions:', error);
                this.existingFunctionNames = new Set();
            }
        },
    }
}
</script>
