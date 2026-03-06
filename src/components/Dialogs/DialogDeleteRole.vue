<template>
    <v-dialog data-cy="delete-role-dialog" v-model="isDialogOpen" max-width="500px">
        <v-card>
            <v-card-title>
                <span class="text-h6">Are you sure you want to delete role?</span>
            </v-card-title>
            <v-card-text>
                <p class="text-body-1">{{ this.role.roleName }}</p>
                <p class="text-body-2" v-if="this.displayUsers">Users List: {{ this.usersList.toString() }}</p>
            </v-card-text>
            <v-card-actions>
                <v-spacer></v-spacer>
                <v-btn variant="text" @click="closeDeleteRoleDialog">
                    Cancel
                </v-btn>
                <v-btn data-cy="confirm-delete-role" variant="text" @click="confirmDeleteProjectDialog">
                    Delete
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
    </template>
    
    <script>
    import klcService from '@/klcService';
    
    export default {
        name: 'DialogDeleteRole',
        data() {
            return {
                isDialogOpen: false,
                role: '',
                usersList: [],
                displayUsers: false
            };
        },
        methods: {
            openDeleteRoleDialog(role, linkedUsers) {
                this.role = role;
                this.usersList = linkedUsers;
                this.displayUsers = this.usersList.length !== 0 ? true : false;
                this.isDialogOpen = true;
            },
            closeDeleteRoleDialog() {
                this.isDialogOpen = false;
                this.$emit('closeDeleteRoleDialog');
            },
            async confirmDeleteProjectDialog() {
                this.isDialogOpen = false;
                const result = await klcService.deleteRole(this.role._id);
                if (result && result.success && result.data.deletedCount == 1) {
                    if(this.usersList.length !== 0) {
                        for(let user of this.usersList) {
                            await klcService.updateUser({ username: user, role: "" });
                        }
                    }
                    this.closeDeleteRoleDialog();
                } else {
                    alert('Backend error deleting role data');
                }
            }
        }
    }
    </script>
    