<template>
<v-card variant="outlined" class="pa-3" :class="isLightTheme ? 'change-card-light' : 'change-card-dark'">
    <!-- Header with change type, step number, and status -->
    <div class="d-flex align-center mb-2">
        <v-chip v-if="change.stepNumber" size="small" :color="primaryColor" variant="flat" class="mr-2" style="color: white;">
            Step {{ change.stepNumber }}
        </v-chip>
        <v-chip size="small" :color="primaryColor" variant="flat" class="mr-2" :style="changeTypeStyle">
            {{ getChangeTypeLabel() }}
        </v-chip>
        <strong class="text-subtitle-2 mr-1">{{ change.nodeName }}</strong>
        <small class="text-caption">({{ change.nodeType }})</small>
        
        <v-spacer></v-spacer>

        <!-- Status indicator -->
        <v-chip v-if="change.status === 'accepted'" :color="successColor" variant="flat" size="small" class="mr-2">
            <v-icon size="small" class="mr-1">mdi-check</v-icon>
            Applied
        </v-chip>
        <v-chip v-else-if="change.status === 'declined'" :color="errorColor" variant="flat" size="small" class="mr-2">
            <v-icon size="small" class="mr-1">mdi-close</v-icon>
            Declined
        </v-chip>


    </div>

    <!-- Description text -->
    <div v-if="change.reasoning" class="text-body-2 mb-2">{{ change.reasoning }}</div>
    <div v-else-if="isNodeCreation" class="text-body-2 mb-3">Create new node with the following properties:</div>
    <div v-else-if="isNodeAddition" class="text-body-2 mb-3">Add the following properties to this node:</div>
    <div v-else-if="isNodeDeletion" class="text-body-2 mb-3">
        <v-icon size="default" :color="errorColor" class="mr-1">mdi-alert</v-icon>
        This will permanently remove the node and all its connections.
    </div>

    <!-- Properties list (for creation/addition/modification) -->
    <div v-if="change.properties && change.properties.length > 0" class="properties-list my-3">
        <div v-for="(prop, propIndex) in change.properties" :key="propIndex" class="property-item mb-2">
            <!-- Single property name for creation/addition -->
            <div v-if="isNodeCreation || isNodeAddition" class="text-caption mb-1">
                <strong>New {{ prop.property }}:</strong>
            </div>

            <!-- Property name for modification -->
            <div v-else-if="!isNodeDeletion" class="text-caption mb-1">
                <!-- If current value is empty, show as "New property:" format -->
                <strong v-if="!prop.currentValue || prop.currentValue === '' || prop.currentValue === '(empty)'">New {{ prop.property }}:</strong>
                <!-- Otherwise show as "Property: name" format -->
                <strong v-else>Property:</strong> <span v-if="prop.currentValue && prop.currentValue !== '' && prop.currentValue !== '(empty)'">{{ prop.property }}</span>
            </div>

            <!-- For creation/addition: show only new value -->
            <div v-if="isNodeCreation || isNodeAddition">
                <!-- Special handling for columnMapping - show as table -->
                <div v-if="prop.property && prop.property.toLowerCase() === 'columnmapping'" class="column-mapping-table">
                    <v-table density="compact" class="property-container">
                        <thead>
                            <tr>
                                <th class="text-center" style="width: 80px;">Include</th>
                                <th>Data Type</th>
                                <th>Data Length</th>
                                <th>Data Precision</th>
                                <th>Original Name</th>
                                <th>Updated Name</th>
                                <th>Transform Logic</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(mapping, idx) in parseColumnMapping(prop.newValue)" :key="idx">
                                <td class="text-center" style="width: 80px;">
                                    <v-icon :color="mapping.include ? 'success' : 'error'" size="small">
                                        {{ mapping.include ? 'mdi-check' : 'mdi-close' }}
                                    </v-icon>
                                </td>
                                <td>{{ mapping.dataType || '' }}</td>
                                <td>{{ mapping.dataLength || '' }}</td>
                                <td>{{ mapping.dataPrecision || '' }}</td>
                                <td>{{ mapping.source || '' }}</td>
                                <td>{{ mapping.target || '' }}</td>
                                <td>
                                    <div v-if="mapping.transform" class="transform-code" style="min-width: 250px; max-width: 400px; overflow-x: auto;">
                                        <MonacoEditor 
                                            :value="mapping.transform" 
                                            language="sql" 
                                            :options="getInlineCodeOptions()" 
                                            style="height: 60px; width: 100%; min-width: 250px;" 
                                        />
                                    </div>
                                    <span v-else class="text-medium-emphasis">—</span>
                                </td>
                            </tr>
                        </tbody>
                    </v-table>
                </div>

                <!-- Code-based properties: Use Monaco Editor -->
                <div v-else-if="isCodeProperty(prop.property, '', prop.newValue)" class="code-editor-container property-container">
                    <MonacoEditor 
                        :value="formatCodeValue(prop.newValue)" 
                        :language="detectLanguage(prop.property, prop.newValue)" 
                        :options="getCodeEditorOptions('new')" 
                        style="height: 200px; width: 100%" 
                    />
                </div>

                <!-- Text-based properties: Use simple text display -->
                <div v-else class="text-value-container pa-2 property-container">
                    <pre class="text-value">{{ formatTextValue(prop.newValue) }}</pre>
                </div>
            </div>

            <!-- For modification: show diff -->
            <div v-else-if="!isNodeDeletion" class="value-diff-container mb-3">
                <!-- Special handling for columnMapping - show as table -->
                <div v-if="prop.property && prop.property.toLowerCase() === 'columnmapping'" class="column-mapping-diff">
                    <!-- New Value Table -->
                    <div class="mb-2">
                        <div class="text-caption mb-1">
                            <strong>New Mapping:</strong>
                        </div>
                        <v-table density="compact" class="property-container">
                            <thead>
                                <tr>
                                    <th class="text-center" style="width: 80px;">Include</th>
                                    <th>Data Type</th>
                                    <th>Data Length</th>
                                    <th>Data Precision</th>
                                    <th>Original Name</th>
                                    <th>Updated Name</th>
                                    <th>Transform Logic</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="(mapping, idx) in parseColumnMapping(prop.newValue)" :key="idx">
                                    <td class="text-center" style="width: 80px;">
                                        <v-icon :color="mapping.include ? 'success' : 'error'" size="small">
                                            {{ mapping.include ? 'mdi-check' : 'mdi-close' }}
                                        </v-icon>
                                    </td>
                                    <td>{{ mapping.dataType || '' }}</td>
                                    <td>{{ mapping.dataLength || '' }}</td>
                                    <td>{{ mapping.dataPrecision || '' }}</td>
                                    <td>{{ mapping.source || '' }}</td>
                                    <td>{{ mapping.target || '' }}</td>
                                    <td>
                                        <div v-if="mapping.transform" class="transform-code" style="min-width: 250px; max-width: 400px; overflow-x: auto;">
                                            <MonacoEditor 
                                                :value="mapping.transform" 
                                                language="sql" 
                                                :options="getInlineCodeOptions()" 
                                                style="height: 60px; width: 100%; min-width: 250px;" 
                                            />
                                        </div>
                                        <span v-else class="text-medium-emphasis">—</span>
                                    </td>
                                </tr>
                            </tbody>
                        </v-table>
                    </div>
                </div>

                <!-- Code-based properties: Show diff editor -->
                <div v-else-if="isCodeProperty(prop.property, prop.currentValue, prop.newValue)" class="code-diff-container">
                    <div class="mb-2">
                        <strong class="text-caption">Code Changes:</strong>
                        <div class="diff-editor-container property-container">
                            <MonacoEditor 
                                :value="formatCodeValue(prop.newValue)" 
                                :diffEditor="true" 
                                :original="formatCodeValue(prop.currentValue)" 
                                :modified="formatCodeValue(prop.newValue)" 
                                :options="getDiffEditorOptions()" 
                                :language="detectLanguage(prop.property, prop.currentValue)" 
                            />
                        </div>
                    </div>
                </div>

                <!-- Text-based properties: Use simple text display -->
                <div v-else class="text-diff-container">
                    <!-- Only show new value if current is empty/null -->
                    <div v-if="!prop.currentValue || prop.currentValue === '' || prop.currentValue === '(empty)'">
                        <div class="text-value-container pa-2 property-container">
                            <pre class="text-value">{{ formatTextValue(prop.newValue) }}</pre>
                        </div>
                    </div>
                    <!-- Show both current and new if current has a value -->
                    <div v-else>
                        <!-- Current Value -->
                        <div class="mb-2">
                            <div class="text-caption mb-1">
                                <strong>Current:</strong>
                            </div>
                            <div class="text-value-container pa-2 property-container">
                                <pre class="text-value">{{ formatTextValue(prop.currentValue) }}</pre>
                            </div>
                        </div>

                        <!-- New Value -->
                        <div class="mb-2">
                            <div class="text-caption mb-1">
                                <strong>New:</strong>
                            </div>
                            <div class="text-value-container pa-2 property-container">
                                <pre class="text-value">{{ formatTextValue(prop.newValue) }}</pre>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Connection Information -->
    <div v-if="change.edges && change.edges.length > 0" class="mt-3 mb-3">
        <div class="text-caption mb-2">
            <v-icon size="small" class="mr-1">mdi-connection</v-icon>
            <strong>Connections ({{ change.edges.length }}):</strong>
        </div>
        <div v-for="(edge, edgeIndex) in change.edges" :key="edgeIndex" class="edge-item mb-2 pa-2 property-container">
            <div class="d-flex align-center mb-1">
                <v-chip size="small" variant="outlined" class="mr-2">{{ edge.sourceNodeAlias || edge.sourceNodeId }}</v-chip>
                <v-icon size="small" class="mx-1">mdi-arrow-right</v-icon>
                <v-chip size="small" variant="outlined">{{ edge.targetNodeAlias || edge.targetNodeId }}</v-chip>
            </div>
            <div class="text-body-2 text-medium-emphasis ml-2">{{ edge.reasoning }}</div>
        </div>
    </div>

    <!-- Action buttons (only show if needed) -->
    <div v-if="showActionButtons" class="d-flex justify-end">
        <v-btn variant="outlined" size="small" class="mr-2 action-btn" @click="$emit('decline')" :disabled="change.isProcessing">
            <v-icon size="small" class="mr-1">mdi-close</v-icon>
            Decline
        </v-btn>
        <v-btn :color="primaryColor" variant="elevated" size="small" class="action-btn" @click="$emit('accept')" :loading="change.isProcessing">
            <v-icon size="small" class="mr-1">mdi-check</v-icon>
            Accept
        </v-btn>
    </div>
</v-card>
</template>

<script>
import MonacoEditor from "monaco-editor-vue3";

export default {
    name: "ChangeCard",
    components: {
        MonacoEditor,
    },
    props: {
        change: {
            type: Object,
            required: true
        },
        showActionButtons: {
            type: Boolean,
            default: false
        },
        isLightTheme: {
            type: Boolean,
            default: true
        }
    },
    emits: ['accept', 'decline'],
    computed: {
        primaryColor() {
            return this.isLightTheme ? '#1867C0' : '#747070ff';
        },
        successColor() {
            return this.isLightTheme ? '#4CAF50' : '#2bbd32ff';
        },
        errorColor() {
            return this.isLightTheme ? '#B00020' : '#ef5350';
        },
        isNodeCreation() {
            return this.change.isGrouped && this.change.isCreation;
        },
        isNodeAddition() {
            return this.change.isGrouped && this.change.isAddition;
        },
        isNodeDeletion() {
            return this.change.isGrouped && this.change.isDeletion ||
                this.change.changeType === 'delete' ||
                this.change.changeType === 'remove';
        },
        changeTypeStyle() {
            if (this.isNodeDeletion) {
                return 'color: white;';
            }
            return this.change.changeType === 'modify' || this.change.changeType === 'update' ? 'color: white !important;' : '';
        }
    },
    methods: {
        getChangeTypeLabel() {
            if (this.isNodeCreation) return 'create';
            if (this.isNodeAddition) return 'add';
            if (this.isNodeDeletion) return this.change.changeType || 'delete';
            return this.change.changeType;
        },
        getChangeTypeColor() {
            if (this.isNodeCreation || this.isNodeAddition) return 'success';
            if (this.isNodeDeletion) return 'red';

            const type = this.change.changeType;
            if (type === 'create' || type === 'add') return 'success';
            if (type === 'delete' || type === 'remove') return 'error';
            if (type === 'modify' || type === 'update') return 'warning';
            return 'info';
        },
        formatCodeValue(value) {
            if (value === null || value === undefined) return "";
            if (typeof value === "string") return value;
            if (typeof value === "object") {
                try {
                    return JSON.stringify(value, null, 2);
                } catch (e) {
                    return String(value);
                }
            }
            return String(value);
        },
        formatTextValue(value) {
            if (value === null || value === undefined) return "(empty)";
            if (typeof value === "string") return value || "(empty)";
            if (typeof value === "object") {
                try {
                    return JSON.stringify(value, null, 2);
                } catch (e) {
                    return String(value);
                }
            }
            return String(value);
        },
        isCodeProperty(property, currentValue, newValue) {
            if (!property) return false;
            const propertyLower = property.toLowerCase();
            return propertyLower === 'querytext' || propertyLower === 'transformationrules';
        },
        detectLanguage(property, value) {
            if (!property) return "plaintext";
            const propertyLower = property.toLowerCase();
            const valueStr = String(value).trim();

            if (propertyLower.includes("query") || propertyLower.includes("sql") || propertyLower === "querytext") {
                return "sql";
            }

            if (propertyLower.includes("script") || propertyLower.includes("js") || valueStr.includes("function") || valueStr.includes("=>")) {
                return "javascript";
            }

            if (valueStr.startsWith("{") || valueStr.startsWith("[")) {
                try {
                    JSON.parse(valueStr);
                    return "json";
                } catch (e) {
                    // Not valid JSON
                }
            }

            if (valueStr.includes("<") && valueStr.includes(">")) {
                return "html";
            }

            return "plaintext";
        },
        getCodeEditorOptions(type) {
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
        },
        getDiffEditorOptions() {
            return {
                theme: this.$vuetify.theme.name === "light" ? "vs" : "vs-dark",
                automaticLayout: true,
                fontSize: 12,
                readOnly: true,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                lineNumbers: "on", // Show line numbers for diff
                folding: true, // Enable folding for diff
                scrollbar: {
                    vertical: "auto",
                    horizontal: "auto",
                },
                suggest: { enabled: false },
                parameterHints: { enabled: false },
                hover: { enabled: true }, // Enable hover for diff details
                contextmenu: false,
                wordWrap: "off", // Disable word wrap for better diff viewing
                renderLineHighlight: "none",
                selectionHighlight: false,
                occurrencesHighlight: false,
                renderWhitespace: "none",
                glyphMargin: true, // Show glyph margin for diff indicators
                lineDecorationsWidth: 10,
                lineNumbersMinChars: 3,
                // Diff-specific options
                enableSplitViewResizing: false,
                renderSideBySide: true, // Side-by-side diff view
                ignoreTrimWhitespace: true,
                renderIndicators: true,
                originalEditable: false,
                modifiedEditable: false,
            };
        },
        getInlineCodeOptions() {
            return {
                theme: this.$vuetify.theme.name === "light" ? "vs" : "vs-dark",
                automaticLayout: false,
                fontSize: 11,
                readOnly: true,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                lineNumbers: "off",
                folding: false,
                scrollbar: {
                    vertical: "hidden",
                    horizontal: "auto",
                    verticalScrollbarSize: 0,
                    horizontalScrollbarSize: 6,
                },
                suggest: { enabled: false },
                parameterHints: { enabled: false },
                hover: { enabled: false },
                contextmenu: false,
                wordWrap: "off",
                renderLineHighlight: "none",
                selectionHighlight: false,
                occurrencesHighlight: false,
                renderWhitespace: "none",
                glyphMargin: false,
                lineDecorationsWidth: 0,
                lineNumbersMinChars: 0,
                overviewRulerLanes: 0,
                hideCursorInOverviewRuler: true,
                overviewRulerBorder: false,
            };
        },
        parseColumnMapping(value) {
            try {
                // If it's already an array, return it
                if (Array.isArray(value)) {
                    return value;
                }
                
                // If it's a string, try to parse it
                if (typeof value === 'string') {
                    const parsed = JSON.parse(value);
                    return Array.isArray(parsed) ? parsed : [parsed];
                }
                
                // If it's an object, wrap it in an array
                if (typeof value === 'object' && value !== null) {
                    return [value];
                }
                
                return [];
            } catch (e) {
                console.error('Error parsing columnMapping:', e);
                return [];
            }
        }
    }
};
</script>

<style lang="scss" scoped>
.change-card-light {
    animation: fadeIn 0.3s ease-in-out;
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    font-size: 0.875rem;
    color: #424242;
    background-color: transparent !important;
}

.change-card-dark {
    animation: fadeIn 0.3s ease-in-out;
    border: 1px solid #e0e0e0 !important;
    border-radius: 8px !important;
    font-size: 0.875rem;
    color: #ffffff;
    background-color: transparent !important;
}

.change-card-light .property-container {
    background-color: #ffffff;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
}

.change-card-dark .property-container {
    background-color: #2a2a2a;
    border: 1px solid #e0e0e0;
    border-radius: 8px;
}

.code-editor-container {
    overflow: hidden;
    overflow-y: auto;
    min-height: 100px;
    max-height: 300px;
}

.diff-editor-container {
    height: 200px;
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

.change-card-light .text-value {
    white-space: pre-wrap;
    font-family: monospace;
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.4;
    color: #424242;
}

.change-card-dark .text-value {
    white-space: pre-wrap;
    font-family: monospace;
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.4;
    color: #ffffff;
}

.change-card-light .edge-item {
    transition: background-color 0.2s ease;

    &:hover {
        background-color: #eeeeee !important;
    }
}

.change-card-dark .edge-item {
    transition: background-color 0.2s ease;

    &:hover {
        background-color: #333333 !important;
    }
}

.change-card-light .text-caption {
    font-size: 0.875rem;
    color: #424242;
}

.change-card-dark .text-caption {
    font-size: 0.875rem;
    color: #ffffff;
}

.change-card-light .text-body-2 {
    font-size: 0.875rem;
    color: #424242;
}

.change-card-dark .text-body-2 {
    font-size: 0.875rem;
    color: #ffffff;
}

.action-btn {
    font-size: 0.875rem !important;
    text-transform: none;
}

.change-card-light .action-btn.v-btn--variant-outlined {
    border: 1px solid #e0e0e0 !important;
}

.change-card-dark .action-btn.v-btn--variant-outlined {
    border: 1px solid #2a2a2a !important;
}
</style>
