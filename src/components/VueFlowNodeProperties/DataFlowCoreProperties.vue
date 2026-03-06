<template>    
<!-- <v-list-item class="pa-2 mb-2">
    <v-list-item-title class="mb-2">Node Name
        <v-tooltip :text="fieldTooltips.name">
                <template v-slot:activator="{ props }">
                    <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                </template>
            </v-tooltip>
    </v-list-item-title>
    <v-text-field label="" v-model="nodeProps.name" variant="outlined" @input="filterTextField($event, 'name')" hide-details clearable density="comfortable"></v-text-field>
</v-list-item> -->

<v-list-item class="pa-2 mb-2">
    <v-list-item-title class="mb-2">Node Name <span class="text-red">*</span>
        <v-tooltip :text="fieldTooltips.alias">
            <template v-slot:activator="{ props }">
                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
            </template>
        </v-tooltip>
    </v-list-item-title>
    <v-text-field name="nodeName" label="" v-model="nodeProps.alias" @input="filterTextField($event, 'alias')" variant="outlined" hide-details clearable density="comfortable"></v-text-field>
</v-list-item>

<v-list-item class="pa-2 mb-2">
    <v-list-item-title class="mb-2">Description
        <v-tooltip :text="fieldTooltips.description">
            <template v-slot:activator="{ props }">
                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
            </template>
        </v-tooltip>

        <!-- Button to generate the description, at the bottom right of the textarea -->
        <v-tooltip v-if="envParameters?.enableGenAI === 'yes'" text="Create description using generative AI">
            <template v-slot:activator="{ props }">
                <v-icon class="ma-2 text-h6" style="float: right;" v-bind="props" @click="generateNodeDescription()">mdi-robot-outline</v-icon>
            </template>
        </v-tooltip>
    </v-list-item-title>

    <!-- Regular v-textarea -->
    <v-textarea label="" v-model="nodeProps.description" :rows="5" variant="outlined" @input="filterTextField($event, 'description')" hide-details no-resize clearable />

    <!-- Button to open Dialog, positioned at the bottom right of the textarea -->
    <v-btn icon @click="textAreaDialog = true" class="btn-expand-textarea" variant="text">
        <v-icon>mdi-arrow-expand-all</v-icon>
    </v-btn>

    <!-- Dialog with expanded v-textarea -->
    <v-dialog v-model="textAreaDialog" persistent max-width="80%">
        <v-card class="pa-2">
            <v-card-title class="headline">Edit Node Description</v-card-title>
            <v-card-text>
                <v-textarea v-model="nodeProps.description" rows="20" variant="outlined" hide-details />
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn @click="textAreaDialog = false">Close</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</v-list-item>

<v-divider class="mt-6 mb-4" v-if="nodeType !== 'process'"></v-divider>
</template>

<script>
import klcService from '@/klcService';
import inputFieldValidation from '@/data/inputFieldValidation.json';
import { validateInputField, getFieldTooltips } from '@/js/dataValidationFunctions';

export default {
    name: 'DataFlowCoreProperties',
    data() {
        return {
            textAreaDialog: false
        };
    },
    methods: {
        filterTextField(event, inputName) {
            const newValue = event.target.value;
            this.nodeProps[inputName] = validateInputField(inputName, newValue);
        },
        async generateNodeDescription() {
            const selectedNode = this.$store.state.selectedNode;
            const nodeData = { id: selectedNode.id, type: selectedNode.type, props: selectedNode.data.props };
            const res = await klcService.generateNodeDescription(this.project.name, this.project.version, this.dataFlow.name, this.nodeId, nodeData, this.outputData);
            if (res.success) {
                this.nodeProps.description = res.data.description;
            } else {
                this.nodeProps.description = 'Backend error generating node description.';
                this.validationAlertText = 'Backend error generating node description.';
                this.showValidationAlert = true;
            }
        },
    },
    computed: {
        envParameters() { 
            return this.$store.state.envParameters;
        },
        project() {
            return this.$store.getters.getProjectDetails;
        },
        dataFlow() {
            return this.$store.getters.getDataFlowDetails;
        },
        nodeId() {
            return this.$store.getters.getSelectedNodeId;
        },
        nodeType() {
            return this.$store.getters.getSelectedNodeType;
        },
        nodeProps() {
            return this.$store.getters.getSelectedNodeProps;
        },
        outputData() {
            const executionData = this.$store.getters.getExecutionData;
            return executionData.slice(0, 5);
        },
        fieldTooltips() {
            return getFieldTooltips(this.$store);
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
</style>
