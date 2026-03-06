<template>
    <v-card class="pa-0 mb-4 border-sm" variant="plain">
        <div class="px-4 pt-2">
            <v-data-table
                :headers="headers"
                :items="dashboards"
                :items-per-page="10"
                
            >
                <template v-slot:item.dashboardName="{ item }">
                    <span class="font-weight-medium">{{ item.dashboardName }}</span>
                </template>

                <template v-slot:item.description="{ item }">
                    <span class="text-truncate" style="max-width: 600px;">
                        {{ item.description || '-' }}
                    </span>
                </template>

                <template v-slot:item.dataSource="{ item }">
                    <v-chip size="small">
                        {{ getDataSourceLabel(item.dataSource) }}
                    </v-chip>
                </template>

                <template v-slot:item.createdAt="{ item }">
                    {{ formatDate(item.createdAt) }}
                </template>

                <template v-slot:item.updatedAt="{ item }">
                    {{ formatDate(item.updatedAt) }}
                </template>

                <template v-slot:item.actions="{ item }">
                    <div class="d-flex justify-center">
                        <v-tooltip location="bottom">
                            <template v-slot:activator="{ props }">
                                <v-btn
                                    icon
                                    size="small"
                                    variant="text"
                                    v-bind="props"
                                    @click="$emit('view', item)"
                                >
                                    <v-icon size="small">mdi-eye</v-icon>
                                </v-btn>
                            </template>
                            <span>View Dashboard</span>
                        </v-tooltip>

                        <v-tooltip location="bottom">
                            <template v-slot:activator="{ props }">
                                <v-btn
                                    icon
                                    size="small"
                                    variant="text"
                                    v-bind="props"
                                    @click="$emit('edit', item)"
                                >
                                    <v-icon size="small">mdi-pencil</v-icon>
                                </v-btn>
                            </template>
                            <span>Edit Dashboard</span>
                        </v-tooltip>

                        <v-tooltip location="bottom">
                            <template v-slot:activator="{ props }">
                                <v-btn
                                    icon
                                    size="small"
                                    variant="text"
                                    v-bind="props"
                                    @click="$emit('delete', item)"
                                >
                                    <v-icon size="small">mdi-delete</v-icon>
                                </v-btn>
                            </template>
                            <span>Delete Dashboard</span>
                        </v-tooltip>
                    </div>
                </template>
            </v-data-table>
        </div>
    </v-card>
</template>

<script>
export default {
    name: 'DashboardList',
    props: {
        dashboards: {
            type: Array,
            default: () => []
        }
    },
    data() {
        return {
            headers: [
                { title: 'Name', key: 'dashboardName', sortable: true, width: '20%' },
                { title: 'Description', key: 'description', sortable: false, width: '35%' },
                { title: 'Data Source', key: 'dataSource', sortable: true, width: '15%' },
                { title: 'Created', key: 'createdAt', sortable: true, width: '12%' },
                { title: 'Modified', key: 'updatedAt', sortable: true, width: '12%' },
                { title: 'Actions', key: 'actions', sortable: false, align: 'center', width: '8%' }
            ]
        };
    },
    methods: {
        formatDate(dateString) {
            if (!dateString) return '-';
            const date = new Date(dateString);
            return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
        },
        getDataSourceLabel(dataSource) {
            if (!dataSource) return 'N/A';
            
            const labels = {
                'glue': 'AWS Glue Data Catalog',
            };
            
            return labels[dataSource] || dataSource.toUpperCase();
        }
    }
}
</script>

<style lang="scss" scoped>
:deep(.v-data-table) {
    font-size: 14px;
}

.text-truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
</style>

