<template>
<v-list>
    <!-- Core Node Properties -->
    <DataFlowCoreProperties />
    
    <!-- Supplemental Node Properties -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Source Name <span class="text-red">*</span></v-list-item-title>
        <v-select label="" v-model="nodeProps.sourceName" :items="nodeInputs" variant="outlined" hide-details density="comfortable"></v-select>
    </v-list-item>

    <!-- Filter Mode Selector -->
    <v-list-item class="pa-2 mb-2">
        <v-list-item-title class="mb-2">Filter Mode <span class="text-red">*</span>
            <v-tooltip text="Select one filter mode. Basic: filter on a single column. Multi-Condition: combine multiple column filters with AND/OR logic. Custom SQL: write a free-form WHERE clause.">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
        </v-list-item-title>
        <v-btn-toggle v-model="filterMode" mandatory density="comfortable" color="primary" class="w-100">
            <v-btn value="basic" size="small" class="flex-grow-1">Basic</v-btn>
            <v-btn value="multi" size="small" class="flex-grow-1">Multi-Condition</v-btn>
            <v-btn value="custom" size="small" class="flex-grow-1">Custom SQL</v-btn>
        </v-btn-toggle>
    </v-list-item>

    <!-- ======== BASIC MODE (existing) ======== -->
    <template v-if="filterMode === 'basic'">
        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Attribute Name <span class="text-red">*</span></v-list-item-title>
            <v-autocomplete label="" :items="dataModelAttributes" item-title="name" item-value="value" v-model="nodeProps.attribute" variant="outlined" auto-select-first hide-details density="comfortable"></v-autocomplete>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Operator <span class="text-red">*</span></v-list-item-title>
            <v-autocomplete label="" :items="allowableConditionOperators" item-title="name" item-value="value" v-model="nodeProps.operator" variant="outlined" auto-select-first hide-details density="comfortable"></v-autocomplete>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Expression <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.expression">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>

            <div style="position: relative;">
                <v-textarea label="" v-model="nodeProps.expression" :rows="3" variant="outlined" @input="filterInputField($event, 'expression')" hide-details no-resize clearable />
                <v-btn icon @click="textAreaDialog = true" class="btn-expand-textarea" variant="text">
                    <v-icon>mdi-arrow-expand-all</v-icon>
                </v-btn>
                <v-dialog v-model="textAreaDialog" persistent max-width="80%">
                    <v-card class="pa-2">
                        <v-card-title class="headline">Edit Expression</v-card-title>
                        <v-card-text>
                            <v-textarea v-model="nodeProps.expression" rows="20" variant="outlined" @input="filterInputField($event, 'expression')" hide-details />
                        </v-card-text>
                        <v-card-actions>
                            <v-spacer></v-spacer>
                            <v-btn @click="textAreaDialog = false">Close</v-btn>
                        </v-card-actions>
                    </v-card>
                </v-dialog>
            </div>
        </v-list-item>

        <v-list-item class="pa-4 mx-2 my-4 border-sm expression-helper">
            <v-list-item-title class="mb-2">Expression Helper</v-list-item-title>
            <v-list-item-subtitle class="mb-2">Select attribute to concatenate</v-list-item-subtitle>
            <v-autocomplete class="mb-4" v-model="selectedInput" :items="dataModelAttributes" item-title="name" item-value="value" label="" hide-details clearable density="comfortable"></v-autocomplete>
            <v-btn class="border-sm" :disabled="!selectedInput" @click="concatenateInput">Concatenate</v-btn>
        </v-list-item>
    </template>

    <!-- ======== MULTI-CONDITION MODE ======== -->
    <template v-if="filterMode === 'multi'">
        <v-list-item class="pa-2 mb-2" v-for="(condition, index) in multiConditions" :key="index">
            <div class="d-flex flex-column w-100">
                <!-- Condition Header Row -->
                <div class="d-flex align-center mb-1">
                    <span class="text-caption font-weight-bold">Condition {{ index + 1 }}</span>
                    <v-spacer></v-spacer>
                    <v-btn v-if="multiConditions.length > 1" icon size="x-small" variant="text" color="red" @click="removeCondition(index)">
                        <v-icon size="small">mdi-close-circle</v-icon>
                    </v-btn>
                </div>

                <!-- Column -->
                <v-autocomplete class="mb-2" :label="'Column *'" :items="dataModelAttributes" item-title="name" item-value="value" v-model="condition.attribute" variant="outlined" auto-select-first hide-details density="comfortable"></v-autocomplete>

                <!-- Operator -->
                <v-autocomplete class="mb-2" :label="'Operator *'" :items="allowableConditionOperators" item-title="name" item-value="value" v-model="condition.operator" variant="outlined" auto-select-first hide-details density="comfortable"></v-autocomplete>

                <!-- Expression -->
                <v-text-field class="mb-2" :label="'Value *'" v-model="condition.expression" variant="outlined" hide-details density="comfortable"></v-text-field>

                <!-- AND/OR connector (not shown on last row) -->
                <div v-if="index < multiConditions.length - 1" class="d-flex align-center justify-center my-1">
                    <v-btn-toggle v-model="condition.logic" mandatory density="compact" color="primary" size="small">
                        <v-btn value="AND" size="x-small">AND</v-btn>
                        <v-btn value="OR" size="x-small">OR</v-btn>
                    </v-btn-toggle>
                </div>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2">
            <v-btn block variant="outlined" size="small" @click="addCondition" prepend-icon="mdi-plus">
                Add Condition
            </v-btn>
        </v-list-item>
    </template>

    <!-- ======== CUSTOM SQL MODE ======== -->
    <template v-if="filterMode === 'custom'">
        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Custom WHERE Clause <span class="text-red">*</span>
                <v-tooltip text="Write a custom SQL WHERE clause. Do not include the WHERE keyword. Use [column name] for columns with spaces. Example: [plant Name] = 'sunil' AND [plant_id] = '123'">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>

            <div style="position: relative;">
                <v-textarea label="" v-model="nodeProps.customExpression" :rows="5" variant="outlined" hide-details no-resize clearable placeholder="e.g. [plant Name] = 'sunil' AND [plant_id] = '123'" />
                <v-btn icon @click="customTextAreaDialog = true" class="btn-expand-textarea" variant="text">
                    <v-icon>mdi-arrow-expand-all</v-icon>
                </v-btn>
                <v-dialog v-model="customTextAreaDialog" persistent max-width="80%">
                    <v-card class="pa-2">
                        <v-card-title class="headline">Edit Custom WHERE Clause</v-card-title>
                        <v-card-text>
                            <v-textarea v-model="nodeProps.customExpression" rows="20" variant="outlined" hide-details placeholder="e.g. [plant Name] = 'sunil' AND [plant_id] = '123'" />
                        </v-card-text>
                        <v-card-actions>
                            <v-spacer></v-spacer>
                            <v-btn @click="customTextAreaDialog = false">Close</v-btn>
                        </v-card-actions>
                    </v-card>
                </v-dialog>
            </div>
        </v-list-item>

        <v-list-item class="pa-4 mx-2 my-4 border-sm expression-helper">
            <v-list-item-title class="mb-2">Expression Helper</v-list-item-title>
            <v-list-item-subtitle class="mb-2">Select attribute to concatenate</v-list-item-subtitle>
            <v-autocomplete class="mb-4" v-model="selectedInput" :items="dataModelAttributes" item-title="name" item-value="value" label="" hide-details clearable density="comfortable"></v-autocomplete>
            <v-btn class="border-sm" :disabled="!selectedInput" @click="concatenateCustomInput">Concatenate</v-btn>
        </v-list-item>
    </template>
</v-list>
</template>

<script>
import allowableConditionOperators from '@/data/allowableConditionOperators.json';
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import { updateNodeData, findNodePropValue, getNodesAndEdges } from '@/js/dataFlowFunctions';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';
import klcService from '@/klcService';

export default {
    name: 'DataFlowFilterProperties',
    components: {
        DataFlowCoreProperties
    },
    data() {
        return {
            allowableConditionOperators,
            textAreaDialog: false,
            customTextAreaDialog: false,
            selectedInput: '',
            logicOptions: [
                { title: 'AND', value: 'AND' },
                { title: 'OR', value: 'OR' }
            ]
        };
    },
    methods: {
        saveNodeProperties() {
            const np = this.nodeProps;
            const mode = this.filterMode;

            // Validate based on filter mode
            if (mode === 'basic') {
                // Check required fields for basic mode
                const requiredFields = ["alias", "sourceName", "attribute", "operator", "expression"];
                for (const rf of requiredFields) {
                    if (!np[rf] || (Array.isArray(np[rf]) && np[rf].length == 0)) {
                        return { success: false, err: 'Must enter a value for all required fields.' };
                    }
                }
            } else if (mode === 'multi') {
                // Check alias and sourceName
                if (!np.alias || !np.sourceName) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
                // Check at least one complete condition
                const conditions = np.conditions || [];
                const validConditions = conditions.filter(c => c.attribute && c.operator && c.expression);
                if (validConditions.length === 0) {
                    return { success: false, err: 'Must have at least one complete condition (Column, Operator, and Value).' };
                }
            } else if (mode === 'custom') {
                // Check alias, sourceName, and customExpression
                if (!np.alias || !np.sourceName || !np.customExpression) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', this.nodeProps.alias)) {
                return { success: false, err: `Output name "${ this.nodeProps.alias }" already used for another node.` };
            }

            // Save the filter mode
            np.filterMode = mode;

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);
            
            return { success: true };
        },
        openCreateConditionDialog() {
            const childComponent = this.$refs.createConditionDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        },
        // Multi-condition methods
        addCondition() {
            if (!this.nodeProps.conditions) {
                this.nodeProps.conditions = [];
            }
            this.nodeProps.conditions.push({
                attribute: null,
                operator: null,
                expression: '',
                logic: 'AND'
            });
        },
        removeCondition(index) {
            this.nodeProps.conditions.splice(index, 1);
        },
        // Custom SQL expression helper
        concatenateCustomInput() {
            if (this.selectedInput) {
                const attribute = (this.selectedInput.attribute || '').trim();
                if (!this.nodeProps.customExpression) {
                    this.nodeProps.customExpression = '';
                }
                this.nodeProps.customExpression += `[${attribute}]`;
                this.selectedInput = null;
            }
        },
        initializeData() {
            setTimeout(async () => {
                // Set default source name
                const nodeInputs = this.$store.getters.getSelectedNodeInputs;
                if (nodeInputs.length > 0) {
                    if (!this.nodeProps.sourceName || this.nodeProps.sourceName.id !== nodeInputs[0].value.id) {
                        this.nodeProps.sourceName = nodeInputs[0].value;
                        this.clearNodeInputData();
                        this.nodeProps.dataModelAttributes = [];
                    }
                } else {
                    this.nodeProps.sourceName = null;
                    this.clearNodeInputData();
                    this.nodeProps.dataModelAttributes = [];
                }

                // Reset condition if input changed
                const sourceName = this.nodeProps.sourceName;
                if (sourceName && sourceName.id) {
                    // Get input node
                    const nodeInputs = this.$store.getters.getSelectedNodeInputs;
                    
                    // Does current source name existing in new inputs?
                    const hasSourceName = nodeInputs.some((x) => x.value.id === sourceName.id);
                    
                    // If not, clear source name
                    if (!hasSourceName) {
                        this.nodeProps.sourceName = null;
                        this.clearNodeInputData();
                        this.nodeProps.dataModelAttributes = [];

                    } else {
                        const dataModelAttributes = this.nodeProps.dataModelAttributes || [];
                        
                        // If no data model attributes, derive them
                        if (dataModelAttributes.length === 0) {
                            // Get source data column mapping
                            const sourceDataAttributes = this.$store.getters.getExecutionResultAttributes(sourceName);

                            // Derive the data model attributes
                            this.nodeProps.dataModelAttributes = sourceDataAttributes;
                        }

                        // If still no data model attributes, try fetching file headers from input-file node
                        if (this.nodeProps.dataModelAttributes.length === 0) {
                            await this.fetchFileHeadersIfAvailable(sourceName);
                        }

                        // If no data model attributes after all attempts, clear
                        if (this.nodeProps.dataModelAttributes.length === 0) {
                            this.clearNodeInputData();
                        }
                    }
                }
            });
        },
        clearNodeInputData() {
            this.nodeProps.attribute = null;
            this.nodeProps.operator = null;
            this.nodeProps.expression = '';
            this.nodeProps.conditions = [];
            this.nodeProps.customExpression = null;
        },
        /**
         * Fetches file headers from an input-file upstream node without requiring execution.
         * Only works when the upstream node is of type 'input-file' and has a file configured.
         */
        async fetchFileHeadersIfAvailable(sourceName) {
            try {
                // Only attempt for input-file upstream nodes
                if (sourceName.type !== 'input-file') return;

                // Find the source node in the VueFlow graph to get its full props
                const { nodes } = getNodesAndEdges();
                const sourceNode = nodes.find(n => n.id === sourceName.id);
                if (!sourceNode) return;

                const sourceProps = (sourceNode.data || {}).props || {};

                // Only proceed if the upstream node has been saved (file uploaded)
                if (!sourceProps.validated) return;

                // For local file source: only proceed if file was successfully uploaded (fileData has a name)
                const fileSource = sourceProps.fileSource;
                if (!fileSource || fileSource === 'local') {
                    if (!sourceProps.fileData || !sourceProps.fileData.name) return;
                }

                // Only proceed if the node has a file configured
                if (!sourceProps.fileName && !sourceProps.s3FilePath && !sourceProps.adlsFilePath) return;

                // Get project details from the store
                const projectDetails = this.$store.getters.getProjectDetails;
                const dataFlowDetails = this.$store.getters.getDataFlowDetails;

                // Call backend API to read file headers without full execution
                const result = await klcService.getNodeFileHeaders(
                    projectDetails.name,
                    projectDetails.version,
                    dataFlowDetails.name,
                    sourceName.id,
                    sourceProps
                );

                if (result.success && result.data && result.data.headers && result.data.headers.length > 0) {
                    // Map headers to the same format as getExecutionResultAttributes
                    const alias = sourceName.alias || sourceName.id;
                    this.nodeProps.dataModelAttributes = result.data.headers.map(column => {
                        const cleanedColumn = column.replace(/[\[\]]/g, '');
                        const parts = cleanedColumn.split('.');
                        let entity, attribute;
                        if (parts.length === 2) {
                            [entity, attribute] = parts;
                        } else {
                            entity = alias;
                            attribute = cleanedColumn;
                        }
                        return {
                            name: `[${entity}.${attribute}]`,
                            value: { entity, attribute }
                        };
                    });
                }
            } catch (error) {
                // Silently fail - user can still run the upstream node manually
                console.warn('Could not auto-fetch file headers:', error);
            }
        },
        filterInputField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        },
        concatenateInput() {
            if (this.selectedInput) {
                const entity = (this.selectedInput.entity || '').toLowerCase().trim();
                const attribute = (this.selectedInput.attribute || '').toLowerCase().trim();
                this.nodeProps.expression += `[${entity}.${attribute}]`;
                this.selectedInput = null;
            }
        },
    },
    computed: {
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        nodeInputs() {
            return this.$store.getters.getSelectedNodeInputs;
        },
        dataModelAttributes() {
            return this.nodeProps.dataModelAttributes || [];
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        },
        filterMode: {
            get() {
                return this.nodeProps.filterMode || 'basic';
            },
            set(value) {
                this.nodeProps.filterMode = value;
                // Initialize conditions array when switching to multi mode
                if (value === 'multi' && (!this.nodeProps.conditions || this.nodeProps.conditions.length === 0)) {
                    this.nodeProps.conditions = [{ attribute: null, operator: null, expression: '', logic: 'AND' }];
                }
            }
        },
        multiConditions() {
            if (!this.nodeProps.conditions || this.nodeProps.conditions.length === 0) {
                this.nodeProps.conditions = [{ attribute: null, operator: null, expression: '', logic: 'AND' }];
            }
            return this.nodeProps.conditions;
        }
    },
    watch: {
        nodeId() {
            this.initializeData();
        }
    },
    mounted() {
        this.initializeData();
    }
}
</script>

<style lang="scss" scoped>
.btn-expand-textarea {
    position: absolute;
    bottom: 5px;
    right: 5px;
    z-index: 1;
    font-size: 12px;
    width: 40px;
    height: 40px;
}
.expression-helper {
    font-size: 10pt;
}
</style>