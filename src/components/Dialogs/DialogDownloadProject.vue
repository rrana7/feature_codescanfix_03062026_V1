<template>
<v-dialog v-model="isDialogOpen" max-width="600px">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Download Project</span>
        </v-card-title>
        <v-card-text class="px-6 py-2">
            <v-form>
                <v-label class="mb-2">
                    Output Type <span class="mx-1 text-red">*</span>
                </v-label>
                <v-select label="" v-model="type" :items="allowableDownloadOptions" variant="outlined" clearable></v-select>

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
            <v-btn variant="text" @click="saveDialog">
                Submit
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>
    
<script>
import klcService from '@/klcService';
import allowableDownloadOptions from '@/data/allowableDownloadOptions.json';

export default {
    name: 'DialogSelectDownloadOption',
    data() {
        return {
            allowableDownloadOptions,
            isDialogOpen: false,
            type: null,
            showValidationAlert: false,
            validationAlertText: '',
            includeChangeLog: false,
        }
    },
    methods: {
        openSelectDownloadOptionDialog() {
            this.type = null;
            this.showValidationAlert = false;
            this.isDialogOpen = true;
            this.includeChangeLog = false;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            if (this.type) {
                this.showValidationAlert = false;
                const { projectName, projectVersion } = this.$store.state;

                switch (this.type) {
                    case 'yaml':
                    case 'yml':
                        await klcService.generateYAML(projectName, projectVersion, undefined, undefined, this.includeChangeLog);
                        break;
                    case 'json':
                        await klcService.generateJSON(projectName, projectVersion, undefined, undefined, this.includeChangeLog);
                        break;
                    case 'pyspark':
                        await klcService.generatePySpark(projectName, projectVersion, undefined, undefined, this.includeChangeLog);
                        break;
                    default:
                        this.validationAlertText = 'Invalid type selected.';
                        this.showValidationAlert = true;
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
