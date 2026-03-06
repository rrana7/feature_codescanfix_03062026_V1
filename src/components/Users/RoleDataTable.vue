<template>
    <v-container class="role-table-container">
        <v-row class="ma-0" align="center">
            <v-col>
                <v-text-field v-model="search" label="Search" prepend-inner-icon="mdi-magnify" variant="outlined"
                    hide-details single-line></v-text-field>
            </v-col>
            <v-col cols="auto">
                <v-tooltip text="Add New Role">
                    <template v-slot:activator="{ props: addNewProps }">
                        <v-btn data-cy="add-role" class="download-btn" v-bind="addNewProps" @click="addRoleDialog" variant="text">
                            <v-icon>mdi-plus-circle-outline</v-icon>
                        </v-btn>
                    </template>
                </v-tooltip>
            </v-col>
        </v-row>
        <v-card class="pa-0 mb-4 border-sm">
            <v-table data-cy="role-table">
                <thead>
                    <tr>
                        <th class="px-4" style="width: 20%;">Role Name</th>
                        <th class="px-8" style="width: 20%;">Application Manager</th>
                        <th class="px-4" style="width: 20%;">Create/Upload Project</th>
                        <th class="px-8" style="width: 20%;">Update Project</th>
                        <th class="px-8" style="width: 20%;">Delete Project</th>
                        <th class="px-8" style="width: 20%;">Download Project</th>
                        <th class="px-8" style="width: 20%;">Generate Code</th>
                        <th class="px-8" style="width: 20%;">Delete</th>
                    </tr>
                </thead>
                <tbody>
                    <tr data-cy="role-row" v-for="item in filteredItems" :key="item.roleName">
                        <td>
                            {{ item.roleName }}
                        </td>
                        <td>
                            <v-switch data-cy="isApplicationManager-switch" v-model="item.isApplicationManager" label="" color="primary"
                                @change="checkboxEvent($event, item, 'isApplicationManager')"></v-switch>
                        </td>
                        <td>
                            <v-switch data-cy="createProject-switch" v-model="item.createProject" label="" color="primary"
                                @change="checkboxEvent($event, item, 'createProject')"></v-switch>
                        </td>
                        <td>
                            <v-switch data-cy="updateProject-switch" v-model="item.updateProject" label="" color="primary"
                                @change="checkboxEvent($event, item, 'updateProject')"></v-switch>
                        </td>
                        <td>
                            <v-switch data-cy="deleteProject-switch" v-model="item.deleteProject" label="" color="primary"
                                @change="checkboxEvent($event, item, 'deleteProject')"></v-switch>
                        </td>
                        <td>
                            <v-switch data-cy="downloadProject-switch" v-model="item.downloadProject" label="" color="primary"
                                @change="checkboxEvent($event, item, 'downloadProject')"></v-switch>
                        </td>
                        <td>
                            <v-switch data-cy="generateCode-switch" v-model="item.generateCode" label="" color="primary"
                                @change="checkboxEvent($event, item, 'generateCode')"></v-switch>
                        </td>
                        <td>
                            <v-btn class="role-delete-btn" @click="deleteItem(item)" variant="text">
                                <v-icon small class="mr-2">
                                    mdi-trash-can
                                </v-icon>
                            </v-btn>
                        </td>
                    </tr>
                </tbody>
            </v-table>
            
            <div class="d-flex justify-end">
                <v-pagination
                    v-model="currentPage"
                    :length="totalPages"
                    @input="changePage"
                >
                </v-pagination>
            </div>
        </v-card>
        

    </v-container>
</template>

<script>

export default {
    name: "RoleDataTable",
    props: {
        items: Array,
        headers: Array,
    },
    data() {
        return {
            search: '',
            currentPage: 1,
            itemsPerPage: 10
        };
    },
    computed: {
        filteredItems() {
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const end = start + this.itemsPerPage;
            return this.items
                .filter(item => item.roleName.toLowerCase().includes(this.search.toLowerCase()))
                .slice(start, end);
        },
        totalPages() {
            return Math.ceil(this.items.length / this.itemsPerPage);
        }
    },
    methods: {
        addRoleDialog() {
            this.$emit('addEditRoleDialog', null);
        },
        deleteItem(item) {
            this.$emit('deleteRoleEvent', item);
        },
        checkboxEvent(event, item, type) {
            const emitObj = {
                checked: event.target.checked,
                type,
                item
            }
            this.$emit('updateRoleEvent', emitObj);
        },
        changePage(page) {
            this.currentPage = page;
        }
    }
};
</script>

<style lang="scss" scoped>
.download-btn {
    height: 55px;
    border: 1px solid;
    border-color: gray;
    font-size: 20px;
}
.role-table-container {
    // max-width: 1500px;
}
</style>