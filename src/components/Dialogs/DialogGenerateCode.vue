<template>
<v-dialog data-cy="generate-code-dialog" v-model="isDialogOpen" max-width="600px">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Generate Output for Flow</span>
        </v-card-title>
        <v-card-text class="px-6 py-2">
            <v-form>
                <v-label class="mb-2">
                    Output Type <span class="mx-1 text-red">*</span>
                </v-label>
                <v-select data-cy="select-code-type" label="" v-model="type" :items="filteredCodeOptions" variant="outlined" clearable></v-select>

                <v-label>
                    Other Options
                </v-label>
                <v-checkbox data-cy="change-log" label="Include Change Log" v-model="includeChangeLog" variant="outlined" compact hide-details density="comfortable"></v-checkbox>
            </v-form>
            <v-alert class="mb-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn data-cy="generate-submit" variant="text" @click="saveDialog">
                Submit
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>
    
<script>
import klcService from '@/klcService';
import allowableCodeOptions from '@/data/allowableCodeOptions.json';
import { getCurrentDataFlow } from '@/js/dataFlowFunctions';

export default {
    name: 'DialogSelectDownloadOption',
    data() {
        return {
            allowableCodeOptions,
            filteredCodeOptions: [],
            isDialogOpen: false,
            type: null,
            includeChangeLog: false,
            showValidationAlert: false,
            validationAlertText: ''
        }
    },
    methods: {
        openDialog() {
            // Get the project type
            const projectType = this.$store.state.projectType.toLowerCase();

            // Filter code generation options for the project type
            this.filteredCodeOptions = this.allowableCodeOptions.filter((x) => projectType === 'rules' ? x.rulesType : x.etlType);
            
            // Set default code generation option
            this.type = this.filteredCodeOptions[0].value;

            // Set default options checkboxes
            this.includeChangeLog = false;
            
            // Clear alerts and open dialog
            this.showValidationAlert = false;
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            if (this.type) {
                this.showValidationAlert = false;
                const { projectName, projectVersion, dataFlowName, dataFlowEnvVars } = this.$store.state;
                const draftDataFlow = await getCurrentDataFlow();

                let result;
                switch (this.type) {
                    case 'yaml':
                    case 'yml':
                        result = await klcService.generateYAML(projectName, projectVersion, dataFlowName, draftDataFlow, this.includeChangeLog, dataFlowEnvVars);
                        break;
                    case 'json':
                        result = await klcService.generateJSON(projectName, projectVersion, dataFlowName, draftDataFlow, this.includeChangeLog);
                        break;
                    case 'pyspark':
                        result = await klcService.generatePySpark(projectName, projectVersion, dataFlowName, draftDataFlow, this.includeChangeLog);
                        break;
                    case 'javascript':
                        result = await klcService.generateJavaScript(projectName, projectVersion, dataFlowName, draftDataFlow, this.includeChangeLog);
                        break;
                    case 'nodesjson':
                        result = await klcService.generatePySparkServiceJSON(projectName, projectVersion, dataFlowName, draftDataFlow, this.includeChangeLog, dataFlowEnvVars);
                        break;
                    case 'bpmn':
                        result = await klcService.generateBPMN(projectName, projectVersion, dataFlowName, draftDataFlow, this.includeChangeLog);
                        break;
                    default:
                        this.validationAlertText = 'Invalid type selected.';
                        this.showValidationAlert = true;
                        return;
                }

                // Check if there was an error
                if (result && !result.success) {
                    this.validationAlertText = result.error || 'Failed to generate code';
                    this.showValidationAlert = true;
                    return;
                }

                this.isDialogOpen = false;
            } else {
                this.validationAlertText = 'Must enter a value for all fields.';
                this.showValidationAlert = true;
            }
        }
    }
}
</script>
