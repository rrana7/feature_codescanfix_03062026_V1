<template>
<v-dialog v-model="isDialogOpen" max-width="500px">
    <v-card>
        <v-card-title>
            <span class="text-h6">Are you sure you want to delete project?</span>
        </v-card-title>
        <v-card-text>
            <p class="text-body-1">{{ this.project.name }}</p>
            <p class="text-body-2">Version: {{ this.project.version }}</p>
            <p class="text-body-2">Description: {{ this.project.description }}</p>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDeleteProjectDialog">
                Cancel
            </v-btn>
            <v-btn class="delete-confirm" variant="text" @click="confirmDeleteProjectDialog">
                Delete
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import klcService from '@/klcService';

export default {
    name: 'DialogDeleteProject',
    data() {
        return {
            isDialogOpen: false,
            project: ''
        };
    },
    methods: {
        openDeleteProjectDialog(project) {
            this.project = project;
            this.isDialogOpen = true;
        },
        closeDeleteProjectDialog() {
            this.isDialogOpen = false;
        },
        async confirmDeleteProjectDialog() {
            this.isDialogOpen = false;
            const res = await klcService.deleteProject(this.project.name, this.project.version, this.project.type);
            if (res.success) {
                this.$store.commit('clearProject', this.project);
                await this.getProjectList();
            } else {
                alert('Backend error deleting project data');
            }
        },
        async getProjectList() {
            const res = await klcService.getProjectList();
            if (res.success) {
                this.$store.commit('setProjectList', res.data);
            } else {
                alert('Backend error getting project data');
            }
        },
    }
}
</script>
