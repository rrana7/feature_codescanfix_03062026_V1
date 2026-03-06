<template>
    <v-list>
        <!-- Core Node Properties -->
        <DataFlowCoreProperties />
        
        <!-- Supplemental Node Properties -->
        <v-list-item class="pa-2 mb-2">
            <v-list-item-title class="mb-2">Service Type <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.serviceType">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-select label="" v-model="nodeProps.serviceType" :items="allowableServiceTypes" variant="outlined" hide-details density="comfortable"></v-select>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'dataflow'">
            <v-list-item-title class="mb-2">Data Flow Name <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.dataFlowName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-autocomplete label="" v-model="nodeProps.dataFlowName" :items="allowableDataFlowNames" variant="outlined" hide-details density="comfortable" auto-select-first></v-autocomplete>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'function'">
            <v-list-item-title class="mb-2">Function Type <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.functionType">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-autocomplete label="" v-model="nodeProps.functionType" :items="allowableFunctionTypes" variant="outlined" hide-details density="comfortable" auto-select-first></v-autocomplete>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'function'">
            <v-list-item-title class="mb-2">Function Name <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.functionName">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <div class="flex-container">
                <v-select label="" v-model="nodeProps.functionName" :items="allowableFunctionNames" variant="outlined" hide-details density="comfortable" class="flex-item" :disabled="!nodeProps.functionType" clearable></v-select>
                <v-tooltip text="Edit selected custom function">
                    <template v-slot:activator="{ props }">
                        <v-btn :disabled="!nodeProps.functionName" v-bind="props" class="flex-item shrink-btn" variant="plain" @click="this.openEditFunctionDialog('existing')">
                            <v-icon>mdi-pencil-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'api'">
            <v-list-item-title class="mb-2">Endpoint <span class="text-red">*</span>
                <v-tooltip :text="fieldTooltips.endpoint">
                    <template v-slot:activator="{ props }">
                        <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                    </template>
                </v-tooltip>
            </v-list-item-title>
            <v-text-field label="" v-model="nodeProps.endpoint" @input="filterTextField($event, 'endpoint')" variant="outlined" hide-details clearable
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'api'">
            <v-list-item-title class="mb-2">Request Type <span class="text-red">*</span></v-list-item-title>
            <v-select label="" v-model="nodeProps.requestType" :items="allowableRequestTypes" variant="outlined"
                hide-details density="comfortable"></v-select>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'api'">
            <v-list-item-title class="mb-2">Content Type <span class="text-red">*</span></v-list-item-title>
            <v-text-field label="" v-model="nodeProps.contentType" variant="outlined" hide-details readonly disabled
                density="comfortable"></v-text-field>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'api'">
            <v-list-item-title class="mb-2">Request Body</v-list-item-title>

            <div style="position: relative;">
                <!-- Regular v-textarea -->
                <v-textarea label="" v-model="nodeProps.requestBody" :rows="5" variant="outlined" hide-details no-resize
                    clearable />

                <!-- Button to open Dialog, positioned at the bottom right of the textarea -->
                <v-btn icon @click="textAreaDialog = true" class="btn-expand-textarea" variant="text">
                    <v-icon>mdi-arrow-expand-all</v-icon>
                </v-btn>

                <!-- Dialog with expanded v-textarea -->
                <v-dialog v-model="textAreaDialog" persistent max-width="80%">
                    <v-card class="pa-2">
                        <v-card-title class="headline">Edit Request Body</v-card-title>
                        <v-card-text>
                            <v-textarea v-model="nodeProps.requestBody" rows="20" variant="outlined" hide-details />
                        </v-card-text>
                        <v-card-actions>
                            <v-spacer></v-spacer>
                            <v-btn @click="textAreaDialog = false">Close</v-btn>
                        </v-card-actions>
                    </v-card>
                </v-dialog>
            </div>
        </v-list-item>

        <v-list-item class="pa-2 mb-2" v-if="nodeProps.serviceType === 'api'">
            <v-list-item-title class="mb-2">Response Path</v-list-item-title>
            <v-text-field label="" v-model="nodeProps.responsePath" variant="outlined" hide-details density="comfortable"></v-text-field>
        </v-list-item>
    </v-list>

    <DialogCustomFunctionEditor ref="editFunctionDialog" :nodeProps="nodeProps" @function-saved="handleFunctionSaved" />
</template>

<script>
import DataFlowCoreProperties from '@/components/VueFlowNodeProperties/DataFlowCoreProperties';
import DialogCustomFunctionEditor from '@/components/Dialogs/DialogCustomFunctionEditor';
import { updateNodeData, findNodePropValue } from '@/js/dataFlowFunctions';

// Import other modules and dropdown allowable values
import klcService from '@/klcService';
import allowableRequestTypes from '@/data/allowableRequestTypes.json';
import allowableServiceTypes from '@/data/allowableServiceTypes.json';
import allowableFunctionTypes from '@/data/allowableFunctionTypes.json';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { filterInputValue, validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowInvokeServiceProperties',
    components: {
        DataFlowCoreProperties,
        DialogCustomFunctionEditor
    },
    data() {
        return {
            allowableRequestTypes,
            allowableServiceTypes,
            allowableFunctionTypes,
            allowableFunctionNames: [],
            textAreaDialog: false,
            requiredFields: {
                "dataflow": ["alias", "serviceType", "dataFlowName"],
                "function": ["alias", "serviceType", "functionType", "functionName"],
                "api": ["alias", "serviceType", "endpoint", "requestType", "contentType"]
            }
        };
    },
    methods: {
        saveNodeProperties() {
            const np = this.nodeProps;

            // Has file source type been provided?
            if (!np.serviceType) {
                return { success: false, err: 'Must enter a value for all required fields.' };
            }

            // Lookup other required fields for source type
            const requiredFields = this.requiredFields[np.serviceType];
            if (!requiredFields) {
                return { success: false, err: 'Issues while validating required fields.' };
            }

            // Validate other required fields
            for (const rf of requiredFields) {
                if (!np[rf]) {
                    return { success: false, err: 'Must enter a value for all required fields.' };
                }
            }

            // Check if output name is unique
            if (findNodePropValue(this.nodeId, 'alias', np.alias)) {
                return { success: false, err: `Output name "${ np.alias }" already used for another node.` };
            }

            // Save data to Vue Flow node properties
            np.validated = true;
            const nodeId = this.nodeId;
            const nodeData = { props: np };
            updateNodeData(nodeId, nodeData);
            
            return { success: true };
        },
        filterOutputName(event) {
            const pattern = 'a-z0-9_';
            const newValue = event.target.value;
            this.nodeProps.alias = filterInputValue(newValue, pattern);
        },
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        },
        async getCustomFunctions() {
            try {
                // If functionType is not set, default to first available type
                if (!this.nodeProps.functionType && this.allowableFunctionTypes.length > 0) {
                    this.nodeProps.functionType = this.allowableFunctionTypes[0].value;
                }

                if (this.nodeProps.functionType) {
                    const projectName = this.$store.state.projectName;
                    const result = await klcService.listCustomFunctions(this.nodeProps.functionType, projectName);
                    if (result.success) {
                        // Extract function names from the response data
                        this.allowableFunctionNames = result.data.map(func => ({
                            title: func.name,
                            value: func.name
                        }));

                        this.allowableFunctionNames.push({ "title": "- Add New Function -", "value": "ADD_NEW_FUNCTION"})

                    } else {
                        console.error('Failed to fetch custom functions');
                        this.allowableFunctionNames = [];
                    }
                }
            } catch (error) {
                console.error('Error fetching custom functions:', error);
                this.allowableFunctionNames = [];
            }
        },
        openEditFunctionDialog(editMode) {
            const childComponent = this.$refs.editFunctionDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog(editMode);
            }
        },
        handleFunctionSaved(data) {            
            // Refresh function list or perform other actions
            this.getCustomFunctions();
        }
    },
    computed: {
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
        },
        allowableDataFlowNames() {
            const currDataFlow = this.$store.state.dataFlowName;
            const dataFlows = this.$store.state.dataFlows || [];
            return dataFlows
                .filter((x) => x.name !== currDataFlow)
                .map((x) => { return { title: x.name, value: x.name }; });
        }
    },
    watch: {
        // Watch for changes in serviceType
        'nodeProps.serviceType': {
            immediate: true,
            handler(newValue) {
                if (newValue === 'function') {
                    // If functionType is not set, default to first available type
                    if (!this.nodeProps.functionType && this.allowableFunctionTypes.length > 0) {
                        this.nodeProps.functionType = this.allowableFunctionTypes[0].value;
                    }
                } else {
                    this.nodeProps.functionType = null;
                }
            }
        },
        // Watch for changes in functionType
        'nodeProps.functionType': {
            handler(newValue) {
                if (this.nodeProps.serviceType === 'function' && newValue) {
                    this.getCustomFunctions();
                }
            }
        },
        // Watch for changes in functionType
        'nodeProps.functionName': {
            handler(newValue) {
                if (newValue === 'ADD_NEW_FUNCTION') {
                    this.nodeProps.functionName = null;
                    this.openEditFunctionDialog('new');
                }
            }
        },
    },
    mounted() {
        this.nodeProps.contentType = 'JSON';

        // If the service type is already set to function when component mounts
        if (this.nodeProps.serviceType === 'function') {
            this.getCustomFunctions();
        }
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

.flex-container {
    width: 100%;
    display: inline-flex;
    align-items: center;
}

.flex-item {
    margin: 0;
}

.query-helper {
    font-size: 10pt;
}
</style>