<template>
    <v-container class="user-table-container">
        <v-row class="ma-0" align="center">
            <v-col>
                <v-text-field v-model="search" label="Search" prepend-inner-icon="mdi-magnify" variant="outlined"
                    hide-details single-line></v-text-field>
            </v-col>
            <v-col cols="auto">
                <v-tooltip text="Add New User">
                    <template v-slot:activator="{ props: addNewProps }">
                        <v-btn class="add-user-btn" v-bind="addNewProps" @click="addUserDialog" variant="text">
                            <v-icon>mdi-plus-circle-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </v-col>
        </v-row>
        <v-card class="pa-0 mb-4 border-sm">
            <v-table data-cy="user-table">
                <thead>
                    <tr>
                        <th class="px-4">Username</th>
                        <th class="px-4">Email</th>
                        <th class="px-8">Active</th>
                        <th data-cy="role-column" class="px-4" style="width: 14%;">Role</th>
                        <th data-cy="application-manager-column" class="px-4" style="width: 10%;">Application Manager</th>
                        <th data-cy="create-upload-column" class="px-4" style="width: 10%;">Create/Upload Project</th>
                        <th data-cy="update-column" class="px-4" style="width: 10%;">Update Project</th>
                        <th data-cy="delete-column" class="px-4" style="width: 10%;">Delete Project</th>
                        <th data-cy="download-column" class="px-4" style="width: 10%;">Download Project</th>
                        <th data-cy="generate-column" class="px-4" style="width: 10%;">Generate Code</th>
                        <th class="px-4">Delete</th>
                    </tr>
                </thead>
                <tbody>
                    <tr data-cy="user-row" v-for="item in filteredItems" :key="item.username">
                        <td>
                            {{ item.username }}
                        </td>
                        <td>
                            {{ item.email }}
                        </td>
                        <td>
                            <v-switch v-model="item.isActive" label="" color="primary"
                                @change="checkboxEvent($event, item, 'active')"></v-switch>
                        </td>
                        <td data-cy="role-cell">
                            <v-select data-cy="role-select" variant="text" label="Select Role" :items="formattedRoles" item-title="roleName"
                                item-value="roleId" v-model="item.role"
                                @update:modelValue="selectRoleEvent(item)"></v-select>
                        </td>
                        <td data-cy="application-manager-cell">
                            <v-checkbox label="" v-model="item.entitlements.isApplicationManager"
                                @change="checkboxEvent($event, item, 'isApplicationManager')" :disabled="isRoleAvailable(item)"></v-checkbox>
                        </td>
                        <td data-cy="create-upload-cell">
                            <v-checkbox label="" v-model="item.entitlements.createProject"
                                @change="checkboxEvent($event, item, 'createProject')" :disabled="isRoleAvailable(item)"></v-checkbox>
                        </td>
                        <td data-cy="update-cell">
                            <v-checkbox v-model="item.entitlements.updateProject" label=""
                                @change="checkboxEvent($event, item, 'updateProject')"
                                :disabled="isRoleAvailable(item)"></v-checkbox>
                        </td>
                        <td data-cy="delete-cell">
                            <v-checkbox v-model="item.entitlements.deleteProject" label=""
                                @change="checkboxEvent($event, item, 'deleteProject')"
                                :disabled="isRoleAvailable(item)"></v-checkbox>
                        </td>
                        <td data-cy="download-cell">
                            <v-checkbox v-model="item.entitlements.downloadProject" label=""
                                @change="checkboxEvent($event, item, 'downloadProject')"
                                :disabled="isRoleAvailable(item)"></v-checkbox>
                        </td>
                        <td data-cy="generate-cell">
                            <v-checkbox v-model="item.entitlements.generateCode" label=""
                                @change="checkboxEvent($event, item, 'generateCode')"
                                :disabled="isRoleAvailable(item)"></v-checkbox>
                        </td>
                        <td>
                            <v-btn class="user-delete-btn" @click="deleteItem(item)" variant="text">
                                <v-icon small class="mr-2" @click="deleteItem(item)">
                                    mdi-trash-can
                                </v-icon>
                            </v-btn>
                        </td>
                    </tr>
                </tbody>
            </v-table>
            <div class="d-flex justify-end">
                <v-pagination v-model="currentPage" :length="totalPages" @input="changePage">
                </v-pagination>
            </div>
        </v-card>
    </v-container>
</template>

<script>

export default {
    name: "UserDataTable",
    props: {
        items: Array,
        roles: {
            type: Array,
            default: () => []
        }
    },
    data() {
        return {
            search: '',
            currentPage: 1,
            itemsPerPage: 10
        };
    },
    methods: {
        addUserDialog() {
            this.$emit('addEditDialog', null);
        },
        deleteItem(item) {
            this.$emit('deleteDialog', item);
        },
        checkboxEvent(event, item, type) {
            const emitObj = {
                checked: event.target.checked,
                type,
                item
            }
            this.$emit('checkboxEvent', emitObj);
        },
        selectRoleEvent(item) {
            this.$emit('selectRoleEvent', { username: item.username, role: item.role });
        },
        changePage(page) {
            this.currentPage = page;
        },
        isRoleAvailable(row) {
            return row.role !== "Select Role";
        }
    },
    computed: {
        formattedRoles() {
            return this.roles.map(role => ({ roleName: role.roleName, roleId: role._id }));
        },
        filteredItems() {
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const end = start + this.itemsPerPage;
            return this.items
                .filter(item => item.username.toLowerCase().includes(this.search.toLowerCase()) || 
                                item.email.toLowerCase().includes(this.search.toLowerCase()))
                .slice(start, end);
        },
        totalPages() {
            return Math.ceil(this.items.length / this.itemsPerPage);
        }
    }
};
</script>

<style lang="scss" scoped>
.add-user-btn {
    height: 55px;
    border: 1px solid;
    border-color: gray;
    font-size: 20px;
}
.user-table-container {
    // max-width: 1500px;
}
</style>