<template>
<v-dialog v-model="isDialogOpen" persistent max-width="80%">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Edit SQL Query Text</span>
        </v-card-title>
        <v-card-subtitle class="mb-2">
            <span>Edit your SQL query below. The editor provides syntax highlighting and auto-completion for SQL keywords.</span>
        </v-card-subtitle>
        <v-card-text>
            <v-label class="mb-2">
                Query Text<span class="mx-1 text-red">*</span>
            </v-label>
            <v-tooltip text="Click here to get hints!">
                <template v-slot:activator="{ props }">
                    <v-btn variant="text" @click="openInfoDialog">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </v-btn>
                </template>
            </v-tooltip>
            <div style="height: 500px; border: 1px solid #ccc;">
                <MonacoEditor :value="queryText" @change="onQueryTextChange" :options="editorOptions" ref="monacoEditor" />
            </div>
            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveDialog" :disabled="!queryText">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
    <DialogSQLEditorInfo ref="sqlEditorInfo" />
</v-dialog>
</template>

<script>
import * as monaco from 'monaco-editor'
import MonacoEditor from 'monaco-editor-vue3'
import DialogSQLEditorInfo from './DialogSQLEditorInfo';

export default {
    name: 'DialogSQLQueryEditor',
    components: {
        MonacoEditor,
        DialogSQLEditorInfo
    },
    props: {
        nodeProps: {
            type: Object,
            required: true
        }
    },
    data() {
        return {
            isDialogOpen: false,
            queryText: '',
            showValidationAlert: false,
            validationAlertText: '',
            suggestions: [],
            editorOptions: {
                // Basic settings
                language: 'sql',                    // Sets language for syntax highlighting
                // theme: 'vs-dark',                   // Dark theme for editor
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
                renderValidationDecorations: 'editable',  // Shows error decorations only on editable content
                hover: {
                    enabled: true,                  // Enables hover tooltips
                    delay: 300                      // Delay before showing tooltip (milliseconds)
                }
            }
        };
    },
    created() {
        this.editorOptions.theme = this.$vuetify.theme.name === 'light' ? 'vs' : 'vs-dark';
    },
    methods: {
        openDialog() {
            // Set query text field
            this.queryText = this.nodeProps.queryText || '';

            // Reset other fields
            this.showValidationAlert = false;
            this.validationAlertText = '';
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            const queryText = (this.queryText || '').trim();
            
            // Check for required data
            if (!queryText) {
                this.validationAlertText = 'SQL query text is required.';
                this.showValidationAlert = true;
                return;
            }

            // Save query text to node props
            this.nodeProps.queryText = queryText;

            // Close the dialog
            this.isDialogOpen = false;
        },
        registerCompletionProvider() {
            // Dispose of previous ones
            const suggestions = this.$store.state.monacoSuggestions;
            if (suggestions) suggestions.dispose();

            // Set new suggestions
            const newSuggestions = monaco.languages.registerCompletionItemProvider('sql', {
                triggerCharacters: ['.', ','],  // Added space to trigger after keywords
                provideCompletionItems: (model, position) => {
                    // Get all suggestions
                    const suggestions = [
                        ...this.getSqlKeywordSuggestions(),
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
        // Get SQL keywords suggestions
        getSqlKeywordSuggestions() {
            const keywords = [
                // Basic queries
                'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT',
                // Joins
                'JOIN', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN',
                // Operators
                'AND', 'OR', 'IN', 'NOT', 'LIKE', 'BETWEEN',
                // Aggregates
                'COUNT', 'SUM', 'AVG', 'MAX', 'MIN',
                // Other
                'DISTINCT', 'AS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END'
            ];

            return keywords.map(keyword => 
                this.createSuggestionItem(keyword, 'Keyword', 'SQL Keyword')
            );
        },
        // Get table and column suggestions from input data
        getDataSuggestions() {
            return this.inputData.flatMap(table => {
                // Table suggestion
                const tableSuggestion = this.createSuggestionItem(
                    table.table,
                    'Class',
                    `Table: ${table.table}`
                );

                // Column suggestions
                const columnSuggestions = table.columns.map(column =>
                    this.createSuggestionItem(
                        column,
                        'Field',
                        `Column from ${table.table}`
                    )
                );

                return [tableSuggestion, ...columnSuggestions];
            });
        },
        openInfoDialog() {
            const childComponent = this.$refs.sqlEditorInfo;
            if (childComponent && childComponent.openInfoDialog) {
                childComponent.openInfoDialog();
            }
        },
        onQueryTextChange(newQueryText) {
            this.queryText = newQueryText;
        }
    },
    computed: {
        inputData() {
            const nodeInputs = this.$store.getters.getSelectedNodeInputs;
            const executionResults = this.$store.getters.getExecutionResults;
            
            return nodeInputs.map((inputNode) => {
                const n = inputNode.value;
                const obj = { table: n.alias, columns: [] };
                if (executionResults[n.id]) {
                    const er = executionResults[n.id];
                    obj.columns = er.headers || [];
                }
                return obj;
            });
        }
    },
    mounted() {
        this.registerCompletionProvider();
    }
}
</script>
