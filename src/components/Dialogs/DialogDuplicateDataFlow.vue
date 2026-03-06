<template>
    <v-dialog data-cy="duplicate-dialog" v-model="isDialogOpen" max-width="500px">
        <v-card class="pa-2">
            <v-card-title>
                <span class="text-h5">New Dataflow Name</span>
            </v-card-title>
            <v-card-subtitle>
                <span>Each field must contain at least one non-space character.</span>
            </v-card-subtitle>
            <v-card-text>
                <v-form class="py-2">
                    <v-label class="mb-2">
                        Name <span class="mx-1 text-red">*</span>
                        <v-tooltip :text="fieldTooltips.dataFlowName">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-text-field name="newDataFlowName" label="" v-model="newDataFlowName" @input="filterInputField($event, 'dataFlowName')" variant="outlined" clearable></v-text-field>
    
                </v-form>
                <v-alert v-if="showDataFlowValidation" density="compact" :text="dataFlowValidationText" type="error"></v-alert>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeAddFlowDialog">
                    Cancel
                </v-btn>
                <v-btn data-cy="save-duplicate-flow" variant="text" @click="saveDialog">
                    Submit
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
    </template>
    
    <script>
    import klcService from '@/klcService';
    import { validateInputField } from '@/js/dataValidationFunctions.js';
    import inputFieldValidation from '@/data/inputFieldValidation.json';
    
    export default {
        name: 'DialogAddDataFlow',
        data() {
            return {
                isDialogOpen: false,
                newDataFlowName: '',
                dataFlowDescription: '',
                showDataFlowValidation: false,
                dataFlowValidationText: ''
            };
        },
        methods: {
            openDuplicateFlowDialog() {
                this.newDataFlowName = '';
                this.showDataFlowValidation = false;
                this.dataFlowValidationText = '';
                this.isDialogOpen = true;
            },
            closeAddFlowDialog() {
                this.isDialogOpen = false;
            },
            async saveDialog() {
                const newDataFlowName = (this.newDataFlowName || '').trim();
    
                let { projectName, projectVersion, dataFlowName } = this.$store.state;
                const newDataFlow = await klcService.duplicateDataFlow(projectName, projectVersion, dataFlowName, newDataFlowName);
                if(newDataFlow.success) {
                    this.getDataFlowList(projectName, projectVersion);
                    this.closeAddFlowDialog();
                } else {
                    this.showDataFlowValidation = true;
                    this.dataFlowValidationText = 'Error in saving dataflow';
                }
            },
            filterInputField(event, fieldName) {
                const fieldValue = event.target.value;
                this[fieldName] = validateInputField(fieldName, fieldValue);
            },
            async getDataFlowList(projectName, projectVersion) {
                const res = await klcService.getDataFlowList(projectName, projectVersion);
                if (res.success) {
                    this.$store.commit('setDataFlowsList', res.data);
                }
            },
        },
        computed: {
            fieldTooltips() {
                const tooltips = {};
                const fieldList = Object.keys(inputFieldValidation);
                for (const field of fieldList) {
                    tooltips[field] = inputFieldValidation[field].tooltip;
                }
                return tooltips;
            }
        }
    }
    </script>
    