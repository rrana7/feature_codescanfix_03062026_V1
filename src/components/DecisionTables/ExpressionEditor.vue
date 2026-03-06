<template>
    <v-card class="pa-0" max-width="100%">
    <v-card-text class="pa-0">
        <v-label class="mb-2">
            Expression<span class="mx-1 text-red">*</span>
        </v-label>
        <div style="height: 300px; border: 1px solid #ccc;">
            <MonacoEditor :value="modelValue" @change="handleQueryTextChange" :options="editorOptions" />
        </div>
    </v-card-text>
</v-card>

</template>

<script>
import * as monaco from 'monaco-editor'
import MonacoEditor from 'monaco-editor-vue3'

export default {
    name: 'ExpressionEditor',
    components: {
        MonacoEditor
    },
    props: {
        expressionProps: {
            type: Object,
            required: false
        },
        dataModelAttributes: Array,
        modelValue: {
            type: String,
            required: true 
        },
    },
    emits: ['update:modelValue'],
    data() {
        return {
            queryText: this.expressionProps.value || '',
            // showValidationAlert: false,
            // validationAlertText: '',
            suggestions: []
        };
    },
    computed: {
        editorOptions() {
            return {
                // Basic settings
                language: 'plaintext',              // Sets language to regular text 
                theme: this.$vuetify.theme.global.name === 'light' ? 'vs' : 'vs-dark',  // Dynamic theme based on app theme
                automaticLayout: true,              // Automatically adjusts layout when container size changes
                fontSize: 14,                       // Text size in pixels
                readOnly: false,                    // Allows editing of text
                
                // Layout and visibility
                minimap: { enabled: true },         // Shows miniature version of code on right side
                scrollBeyondLastLine: false,        // Prevents scrolling past the last line
                lineNumbers: 'on',                  // Shows line numbers on the left

                // Editor behavior
                tabSize: 4,                         // Number of spaces for each tab
                insertSpaces: true,                 // Uses spaces instead of tab characters
                folding: true,                      // Enables code folding/collapsing
                autoIndent: true,                   // Automatically indents new lines
                smoothScrolling: true,              // Enables smooth scrolling animation
                
                // Disable problematic features
                links: false,                       // Disables clickable links in editor
                
                // Suggestions and hints
                suggestSelection: 'first',          // Automatically selects first suggestion
                parameterHints: { enabled: true },  // Shows hints for function parameters
                suggest: {
                    insertMode: 'insert',           // Inserts suggestion at cursor (vs replacing)
                    snippetsPreventQuickSuggestions: false,  // Allows suggestions within snippets
                    showWords: true,                // Shows words from current file in suggestions
                    showSnippets: true,             // Shows code snippets in suggestions
                    preview: true,                  // Shows preview of suggestion
                    previewMode: 'prefix',          // Shows suggestion preview before current text
                },
                
                // Suggestion triggers
                quickSuggestions: {
                    other: true,                    // Enables suggestions in general text
                    comments: true,                 // Enables suggestions in comments
                    strings: true                   // Enables suggestions in strings
                },
                suggestOnTriggerCharacters: true,   // Shows suggestions when typing trigger chars
                acceptSuggestionOnEnter: 'on',      // Accepts suggestion when pressing enter
                
                // Cursor and selection
                cursorBlinking: 'smooth',           // Smooth cursor fade in/out
                cursorSmoothCaretAnimation: true,   // Smooth cursor movement animation
                
                // Scrollbar
                scrollbar: {
                    vertical: 'visible',            // Always shows vertical scrollbar
                    horizontal: 'visible',          // Always shows horizontal scrollbar
                    useShadows: false              // Disables scrollbar shadows
                },
                
                // Accessibility and readability
                lineHeight: 20,                     // Height of each line in pixels
                
                // Performance
                // renderValidationDecorations: 'editable',  // Shows error decorations only on editable content
                hover: {
                    enabled: true,                  // Enables hover tooltips
                    delay: 300                      // Delay before showing tooltip (milliseconds)
                }
            };
        }
    },
    methods: {
        handleQueryTextChange(newText) {
            this.queryText = newText; 
           // let RuleAction or RuleCondition know there was a change in the text
            this.$emit('update:modelValue', newText);
        },
        registerCompletionProvider() {
            // Dispose of previous ones
            const suggestions = this.$store.state.monacoSuggestions;
            if (suggestions) suggestions.dispose();

            // Set new suggestions
            const newSuggestions = monaco.languages.registerCompletionItemProvider('plaintext', {
                triggerCharacters: ['.', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],  // Added space to trigger after keywords
                provideCompletionItems: (model, position) => {
                    // Get all suggestions
                    const suggestions = [
                        ...this.getExpressionSuggestions(),
                        ...this.getDataSuggestions()
                    ];
                    return { suggestions };
                }
                
            });
            this.$store.commit('setMonacoSuggestions', newSuggestions);
        },
        // Helper method to create suggestion items
        createSuggestionItem(label, kind, detail) {
            return {
                label,
                kind: monaco.languages.CompletionItemKind[kind],
                insertText: label,
                detail
            };
        },
        // creates suggestions for the Action Value or Condtion Value based on the curent Rule Group's actions / conditions
        getExpressionSuggestions() {
            if (!this.expressionProps.list || this.expressionProps.list.length === 0) {
                return [];

            }
            // Set for keeping track of unique expression values
            const uniqueVals = new Set();

            // type will be action or condition
            return this.expressionProps.list.filter(type => {
                const value = type.value;
                if (!value || uniqueVals.has(value)) {
                    return false; 
                } else {
                    uniqueVals.add(value);
                    return true; // filter for unique values to prevent duplicates
                }
            }).map(type => this.createSuggestionItem(
                type.value,
                'Value',
                `Rule Group ${this.expressionProps.type} Value`
            ));
        },
        // Get data model attribute suggestions
        getDataSuggestions() {
            return this.dataModelAttributes.map(attribute => 
                this.createSuggestionItem(
                attribute.name,    
                'Field', 'Data Model Attribute'));
        },
    },
    mounted() {
        this.registerCompletionProvider();
    }
}
</script>
