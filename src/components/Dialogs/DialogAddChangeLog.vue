<template>
    <v-dialog data-cy="checkin-event-dialog" v-model="isDialogOpen" max-width="600px" max-height="auto" persistent >
        <v-card>
            <v-card-title>Checkin Event Rule</v-card-title>
            <v-card-text>
                <v-form >
                    <v-label class="mb-2">
                        Jira Issue ID
                    </v-label>
                    <v-text-field data-cy="jira-issue-id-input" class="margin-lft10" label="" v-model="jiraIssueId"
                        @input="filterInputField($event, 'jiraIssueId')" clearable></v-text-field>
                    <v-label class="mb-2">
                        Comments
                    </v-label>
                    <v-textarea data-cy="comments-input" class="margin-lft10" label="" v-model="comments" :rows="5" variant="outlined" 
                        @input="filterInputField($event, 'comments')" hide-details no-resize clearable />
                </v-form>
                <v-alert v-if="showFormError" density="compact" type="error">{{ errorText }}</v-alert>
            </v-card-text>

            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDialog"> Cancel</v-btn>
                <v-btn data-cy="save-button" variant="text" @click="saveChangeLog">Save</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
<script>
import klcService from '@/klcService';
import { validateInputField } from '@/js/dataValidationFunctions.js';

export default {
    name: 'AddChangeLogDialog',
    data() {
        return {
            isDialogOpen: false,
            showFormError: false,
            errorText: '',
            text: '',
            jiraIssueId: '',
            comments: ''
        };
    },
    methods: {
        openChangeLogDialog() {
            this.isDialogOpen = true;
            this.jiraIssueId = '';
            this.comments = '';
            this.errorText = '';
            this.showFormError = false;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        filterInputField(event, fieldName) {
            const fieldValue = event.target.value;
            this[fieldName] = validateInputField(fieldName, fieldValue);
        },
        async saveChangeLog() {
            this.showFormError = false;
            const projectName = this.$store.state.projectName;
            const dataFlowName = this.$store.state.dataFlowName;
            const projectVersion = this.$store.state.projectVersion;
            const user = this.$store.state.auth.username;

            const result = await klcService.createChangeLog(this.jiraIssueId, this.comments, projectName, projectVersion, dataFlowName, user);
            if (result && result.success) {
                this.closeDialog();
                this.$emit('changeLogSaved');
            } else {
                this.showFormError = true;
                this.errorText = result.error;
            }
        }
    }
};
</script>
<style lang="scss" scoped>
.margin-lft10 {
    margin-left: 10px;
}

.form-container {
    height: 150px;
}
</style>