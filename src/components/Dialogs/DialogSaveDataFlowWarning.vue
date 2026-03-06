<template>
    <v-dialog v-model="isDialogVisible" max-width="600px" max-height="400px">
        <v-card>
            <v-card-title>Warning: Unsaved Changes Detected</v-card-title>
            <v-card-text>
                <div class="unsaved-changes-warning">
                    <p>Another user has made changes to this dataflow. If you save now, you might overwrite those changes. Please refresh your page or review the changes before proceeding.</p>
                </div>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn @click="closeDialog">Cancel</v-btn>
                <v-btn @click="handleOverride">Override</v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
<script>

export default {
    data() {
        return {
            isDialogVisible: false
        };
    },
    methods: {
        openWarningDialog() {
            this.isDialogVisible = true;
        },
        closeDialog() {
            this.isDialogVisible = false;
        },
        handleOverride() {
            this.$store.commit('setOverrideDf', true);
            this.$emit('updateDataFlowEvent');
            this.closeDialog();
        }
    }
};
</script>
