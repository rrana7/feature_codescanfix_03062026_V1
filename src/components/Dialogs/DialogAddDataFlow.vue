<template>
<v-dialog data-cy="dataflow-dialog" v-model="isDialogOpen" max-width="500px">
    <v-card class="pa-2">
        <v-card-title>
            <span v-if="!editFlow" class="text-h5">{{header}}</span>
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
                <v-text-field name="dataFlowName" label="" v-model="dataFlowName" @input="filterInputField($event, 'dataFlowName')" variant="outlined" clearable></v-text-field>

                <v-label class="mb-2">
                    Description <span class="mx-1 text-red">*</span>
                    <v-tooltip :text="fieldTooltips.dataFlowDescription">
                        <template v-slot:activator="{ props }">
                            <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                        </template>
                    </v-tooltip>
                </v-label>
                <v-textarea name="dataFlowDescription" label="" rows="2" v-model="dataFlowDescription" @input="filterInputField($event, 'dataFlowDescription')" variant="outlined" no-resize clearable></v-textarea>
            </v-form>
            <v-alert class="error-alert" v-if="showDataFlowValidation" density="compact" :text="dataFlowValidationText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeAddFlowDialog">
                Cancel
            </v-btn>
            <v-btn class="dataflow-save" variant="text" @click="saveAddFlowDialog">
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
            dataFlowName: '',
            dataFlowDescription: '',
            showDataFlowValidation: false,
            dataFlowValidationText: '',
            header: "Add New Flow",
            updateFlow: false,
            dataFlowId: ''
        };
    },
    methods: {
        openAddFlowDialog(id = '', dataFlowName = '', dataFlowDescription = '', editFlow = false) {
            this.dataFlowName = dataFlowName;
            this.dataFlowDescription = dataFlowDescription;
            this.showDataFlowValidation = false;
            this.dataFlowValidationText = '';
            this.isDialogOpen = true;
            this.dataFlowId = id;
            this.updateFlow = editFlow;
            this.header = editFlow ? "Update Flow" : "Add New Flow"
        },
        closeAddFlowDialog() {
            this.isDialogOpen = false;
        },
        async saveAddFlowDialog() {
            const dataFlowName = (this.dataFlowName || '').trim();
            const dataFlowDescription = (this.dataFlowDescription || '').trim();

            if (dataFlowName && dataFlowDescription) {
                const { projectName, projectVersion } = this.$store.state;

                let res = {};
                if(this.updateFlow){
                    // Pass both name and description for update
                    res = await klcService.updateDataFlow(projectName, this.dataFlowId, { name: dataFlowName, description: dataFlowDescription });
                } else {
                    res = await klcService.createDataFlow(projectName, projectVersion, dataFlowName, dataFlowDescription);
                }
                if (res.success) {
                    await this.getDataFlowList(projectName, projectVersion);

                    // Use the new name after update
                    const res2 = await klcService.getDataFlow(projectName, projectVersion, dataFlowName)
                    if (res2.success) {
                        this.$store.commit('setDataFlow', res2.data);
                        this.isDialogOpen = false;
                    } else {
                        this.dataFlowValidationText = 'Backend error getting new data flow.';
                        this.showDataFlowValidation = true;
                    }
                } else {
                    this.dataFlowValidationText = res.error || 'Backend error adding data flow.';
                    this.showDataFlowValidation = true;
                }
            } else {
                this.dataFlowValidationText = 'Please fill in all required fields.';
                this.showDataFlowValidation = true;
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
            } else {
                this.dataFlowValidationText = 'Backend error getting data flows.';
                this.showDataFlowValidation = true;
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
