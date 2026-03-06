<template>
<v-dialog v-model="isDialogOpen" max-width="500px">
    <v-card>
        <v-card-title>
            <span class="text-h6">Are you sure you want to delete flow?</span>
        </v-card-title>
        <v-card-text>
            <p class="text-body-1">{{ this.dataFlow.name }}</p>
            <p class="text-body-2">{{ this.dataFlow.description }}</p>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDeleteFlowDialog">
                Cancel
            </v-btn>
            <v-btn class="delete-confirm" variant="text" @click="confirmDeleteFlowDialog">
                Delete
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import klcService from '@/klcService';

export default {
    name: 'DialogDeleteDataFlow',
    data() {
        return {
            isDialogOpen: false,
            dataFlow: ''
        };
    },
    methods: {
        openDeleteFlowDialog(dataFlow) {
            this.dataFlow = dataFlow;
            this.isDialogOpen = true;
        },
        closeDeleteFlowDialog() {
            this.isDialogOpen = false;
        },
        async confirmDeleteFlowDialog() {
            this.isDialogOpen = false;
            const { projectName, projectVersion } = this.$store.state;
            
            const res = await klcService.deleteDataFlow(projectName, projectVersion, this.dataFlow.name);
            if (res.success) {
                this.$store.commit('clearDataFlow', this.dataFlow.name);
                await this.getDataFlowList(projectName, projectVersion);
            } else {
                alert('Backend error deleting data flow');
            }
        },
        async getDataFlowList(projectName, projectVersion) {
            const res = await klcService.getDataFlowList(projectName, projectVersion);
            if (res.success) {
                this.$store.commit('setDataFlowsList', res.data);
            } else {
                alert('Backend error getting data flows');
            }
        },
    }
}
</script>
