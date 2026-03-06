<template>
<v-card variant="text">
    <v-card-title>Settings Panel</v-card-title>
    <v-card-text>
        <div class="d-flex flex-column align-center justify-center" style="min-height: 400px;">
            <v-icon size="120" color="grey-lighten-1" class="mb-4">mdi-cog</v-icon>
            <p class="text-h6 text-grey">Settings options coming soon</p>
        </div>
        
        <v-card v-if="isApplicationManager" class="pa-4 mb-6" variant="tonal">
            <v-card-title data-cy="user-management-heading">User Management</v-card-title>
            <v-card-text>
                <UserDataTable :items="userList" :roles="rolesList" @addEditDialog="addEditUserDialog" @deleteDialog="deleteUser" @checkboxEvent="onCheckboxEvent" @selectRoleEvent="onUserRoleUpdate" />
            </v-card-text>
        </v-card>
        <v-card v-if="isApplicationManager" class="pa-4 mb-6" variant="tonal">
            <v-card-title>Roles Management</v-card-title>
            <v-card-text>
                <RoleDataTable :items="rolesList" :headers="roleTableHeaders" @addEditRoleDialog="addEditRoleDialog" @updateRoleEvent="updateRole" @deleteRoleEvent="deleteRoleDialog" />
            </v-card-text>
        </v-card>
    </v-card-text>
</v-card>
<DialogAddUser ref="addUserDialog" @closeAddEditDialog="getUsers" />
<DialogAddRole ref="addRoleDialog" @closeAddRoleDialog="getRoles" />
<DialogDeleteRole ref="deleteRoleDialog" @closeDeleteRoleDialog="initializeTables" />
</template>

<script>
import klcService from '@/klcService';
import UserDataTable from '@/components/Users/UserDataTable';
import DialogAddUser from '@/components/Dialogs/DialogAddUser';
import DialogAddRole from '@/components/Dialogs/DialogAddRole';
import DialogDeleteRole from './DialogDeleteRole.vue';
import RoleDataTable from '@/components/Users/RoleDataTable';
import userTableHeaders from '@/data/userTableHeaders.json';
import roleTableHeaders from '@/data/roleTableHeaders.json';

export default {
    components: {
        DialogAddUser,
        UserDataTable,
        DialogAddRole,
        RoleDataTable,
        DialogDeleteRole
    },
    data() {
        return {
            search: '',
            userList: [],
            rolesList: [],
            roleTableHeaders: roleTableHeaders
        };
    },
    created() {
        this.initializeTables();
    },
    methods: {
        initializeTables() {
            this.getRoles();
            this.getUsers();
        },
        addEditUserDialog() {
            const childComponent = this.$refs.addUserDialog;
            if (childComponent && childComponent.openAddUserDialog) {
                childComponent.openAddUserDialog();
            }
        },
        addEditRoleDialog() {
            const childComponent = this.$refs.addRoleDialog;
            if (childComponent && childComponent.openAddRoleDialog) {
                childComponent.openAddRoleDialog();
            }
        },
        deleteRoleDialog(role) {
            const childComponent = this.$refs.deleteRoleDialog;
            if (childComponent && childComponent.openDeleteRoleDialog) {
                const userLinkedToRole = this.userList.filter(user => { return user.role == role._id }).map(user => { return user.username });
                childComponent.openDeleteRoleDialog(role, userLinkedToRole);
            }
        },
        async deleteUser(item) {
            const result = await klcService.deleteUser(item.username);
            if (result && result.success && result.data.deletedCount == 1) {
                this.getUsers();
                alert('User deleted successfully!')
            }
        },
        async getUsers() {
            const result = await klcService.getUsers();
            if (result && result.success) {
                this.userList = result.data;
                this.userList.map(user => {
                    return user.role ? user.role : user.role = 'Select Role'
                });
            }
        },
        async getRoles() {
            const result = await klcService.getRoles();
            if (result && result.success) {
                this.rolesList = result.data;
            }
        },
        async onCheckboxEvent(event) {
            const {
                checked,
                type,
                item
            } = event;
            let updateObj = {
                username: item.username,
            };
            if(type == 'active') {
                updateObj['isActive'] = checked;
            } else updateObj[`entitlements.${type}`] = checked;
            const result = await klcService.updateUser(updateObj);
            if (result && result.success && result.data.modifiedCount == 1) {
                this.getUsers();
            }
        },
        async onUserRoleUpdate(event) {
            let updateObj = {
                username: event.username,
                role: event.role
            };
            const result = await klcService.updateUser(updateObj);
            if (result && result.success && result.data.modifiedCount == 1) {
                this.$store.state.auth.role = event.role;
                this.getUsers();
            }
        },
        async updateRole(event) {
            const {
                checked,
                type,
                item
            } = event;
            let updateObj = {};
            updateObj[`entitlements.${type}`] = checked;
            const result = await klcService.updateRole(item._id, updateObj);
            if (result && result.success && result.data.modifiedCount == 1) {
                this.initializeTables();
            }
        }
    },
    computed: {
        isApplicationManager() {
            return this.$store.getters.getUserData.entitlements ? this.$store.getters.getUserData.entitlements.isApplicationManager : false;
        },
        formattedHeaders() {
            if (this.isApplicationManager) {
                const newHeader = {
                    title: 'Application Manager',
                    key: 'isApplicationManager'
                }
                userTableHeaders.splice(userTableHeaders.length - 1, 0, newHeader);
            }
            return userTableHeaders;
        }
    }
};
</script>

<style lang="scss" scoped>
.settings-container {
    padding: 15px;
    height: 800px;
}

.cards-container {
    margin-top: 10px;
}

.close-popup {
    position: absolute !important;
    right: 20px;
    top: -25px;
    transform: translate(50%, -50%);
    background-color: transparent !important;
}

.close-popup .mdi {
    font-size: 24px;
}
</style>
