<template>
    <v-form ref="dashboardForm" v-model="formValid">
        <v-card-text class=" px-0 py-2">
            <!-- Basic Information -->
            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    Name <span class="text-red">*</span>
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>A unique name to identify this dashboard</span>
                    </v-tooltip>
                </v-list-item-title>
                <v-text-field
                    v-model="localDashboard.dashboardName"
                    label=""
                    :rules="[rules.required]"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                    @input="emitChange"
                ></v-text-field>
            </v-list-item>

            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    Description
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>Optional description explaining the purpose of this dashboard</span>
                    </v-tooltip>
                </v-list-item-title>
                <v-textarea
                    v-model="localDashboard.description"
                    label=""
                    variant="outlined"
                    density="compact"
                    rows="2"
                    hide-details
                    no-resize
                    @input="emitChange"
                ></v-textarea>
            </v-list-item>

            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    Data Source <span class="text-red">*</span>
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>Select the data source type for this dashboard</span>
                    </v-tooltip>
                </v-list-item-title>
                <v-select
                    v-model="localDashboard.dataSource"
                    :items="dataSourceOptions"
                    label=""
                    :rules="[rules.required]"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                    @input="emitChange"
                ></v-select>
            </v-list-item>

            <!-- Data Source Configuration (Only show when Glue is selected) -->
            <template v-if="localDashboard.dataSource === 'glue'">
                <v-divider class="my-6"></v-divider>

                <v-list-item-title class="px-2 mb-4 font-weight-medium">
                    Configure Data Source
                </v-list-item-title>

            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    AWS Credentials
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>AWS credentials to use for accessing the Glue Data Catalog</span>
                    </v-tooltip>
                </v-list-item-title>
                <v-select
                    v-model="localDashboard.config.credentials"
                    :items="credentialsList"
                    item-title="name"
                    item-value="name"
                    label=""
                    variant="outlined"
                    density="compact"
                    hide-details
                    clearable
                    @input="emitChange"
                ></v-select>
            </v-list-item>

            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    Database Name <span class="text-red">*</span>
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>The name of the Glue database to query</span>
                    </v-tooltip>
                </v-list-item-title>
                <v-text-field
                    v-model="localDashboard.config.databaseName"
                    label=""
                    :rules="[rules.required]"
                    variant="outlined"
                    density="compact"
                    hide-details="auto"
                    @input="emitChange"
                ></v-text-field>
            </v-list-item>

            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    Table Name
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>The table to query (required if SQL query is not provided)</span>
                    </v-tooltip>
                </v-list-item-title>
                <v-text-field
                    v-model="localDashboard.config.tableName"
                    label=""
                    variant="outlined"
                    density="compact"
                    hide-details
                    hint="If not specified, SQL query is required"
                    persistent-hint
                    @input="emitChange"
                ></v-text-field>
            </v-list-item>

            <v-list-item class="pa-2 mb-2">
                <v-list-item-title class="mb-2">
                    SQL Query
                    <v-tooltip location="right">
                        <template v-slot:activator="{ props }">
                            <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                        </template>
                        <span>Custom SQL query to execute (required if table name is not provided)</span>
                    </v-tooltip>
                </v-list-item-title>
                <div style="position: relative;">
                    <v-textarea
                        v-model="localDashboard.config.sqlQuery"
                        label=""
                        variant="outlined"
                        density="compact"
                        rows="2"
                        hide-details
                        hint="Leave empty to query entire table"
                        persistent-hint
                        no-resize
                        @input="emitChange"
                    ></v-textarea>
                    
                    <!-- Button to open Monaco Editor Dialog -->
                    <v-btn icon @click="openSqlQueryDialog" class="btn-expand-textarea" variant="text">
                        <v-icon>mdi-arrow-expand-all</v-icon>
                    </v-btn>
                    
                    <!-- Dialog with Monaco Editor -->
                    <DialogSQLQueryEditor ref="sqlQueryDialog" :nodeProps="sqlQueryEditorProps" />
                </div>
            </v-list-item>

            <!-- Advanced Options Accordion -->
            <v-expansion-panels class="mt-4 mb-2 px-2" variant="default">
                <v-expansion-panel elevation="0" class="border-sm">
                    <v-expansion-panel-title>
                        <template v-slot:default>
                            <v-icon start>mdi-cog-outline</v-icon>
                            Advanced Options
                        </template>
                    </v-expansion-panel-title>
                    <v-expansion-panel-text>
                        <v-list-item class="pa-2 mb-2">
                            <v-list-item-title class="mb-2">
                                Athena Workgroup
                                <v-tooltip location="right">
                                    <template v-slot:activator="{ props }">
                                        <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                                    </template>
                                    <span>The Athena workgroup to use for query execution</span>
                                </v-tooltip>
                            </v-list-item-title>
                            <v-text-field
                                v-model="localDashboard.config.workgroup"
                                label=""
                                variant="outlined"
                                density="compact"
                                hide-details
                                @input="emitChange"
                            ></v-text-field>
                        </v-list-item>

                        <v-list-item class="pa-2 mb-2">
                            <v-list-item-title class="mb-2">
                                Cross-Account Role ARN
                                <v-tooltip location="right">
                                    <template v-slot:activator="{ props }">
                                        <v-icon v-bind="props" size="small" class="ml-2">mdi-information-outline</v-icon>
                                    </template>
                                    <span>IAM role ARN for cross-account access to AWS resources</span>
                                </v-tooltip>
                            </v-list-item-title>
                            <v-text-field
                                v-model="localDashboard.config.crossAccountRoleArn"
                                label=""
                                variant="outlined"
                                density="compact"
                                hide-details
                                @input="emitChange"
                            ></v-text-field>
                        </v-list-item>
                    </v-expansion-panel-text>
                </v-expansion-panel>
            </v-expansion-panels>
            </template>
        </v-card-text>

        <!-- Action Buttons -->
        <v-card-actions class="px-0 pt-4 pb-2">
            <v-spacer></v-spacer>
            <v-btn 
                variant="text" 
                @click="$emit('cancel')"
                class="mr-2"
            >
                Cancel
            </v-btn>
            <v-btn 
                variant="text"
                @click="handleSave"
                :disabled="!formValid"
            >
                {{ isEditMode ? 'Update' : 'Create' }}
            </v-btn>
        </v-card-actions>
    </v-form>
</template>

<script>
import DialogSQLQueryEditor from '@/components/Dialogs/DialogSQLQueryEditor';

export default {
    name: 'DashboardForm',
    components: {
        DialogSQLQueryEditor
    },
    props: {
        dashboard: {
            type: Object,
            required: true
        },
        credentialsList: {
            type: Array,
            default: () => []
        },
        isEditMode: {
            type: Boolean,
            default: false
        }
    },
    data() {
        return {
            localDashboard: JSON.parse(JSON.stringify(this.dashboard)),
            formValid: false,
            dataSourceOptions: [
                { title: 'AWS Glue Data Catalog', value: 'glue' }
            ],
            rules: {
                required: value => !!value || 'Required field'
            },
            // Reactive object for Monaco editor
            sqlQueryEditorProps: {
                queryText: ''
            }
        };
    },
    watch: {
        // Watch for changes from the Monaco editor dialog and sync back
        'sqlQueryEditorProps.queryText'(newVal) {
            if (this.localDashboard.config.sqlQuery !== newVal) {
                this.localDashboard.config.sqlQuery = newVal;
            }
        }
    },
    methods: {
        emitChange() {
            this.$emit('update:dashboard', this.localDashboard);
        },
        handleSave() {
            if (this.$refs.dashboardForm.validate()) {
                // Validate either table name or SQL query is provided
                if (!this.localDashboard.config.tableName && !this.localDashboard.config.sqlQuery) {
                    this.$emit('validation-error', 'Please provide either a table name or SQL query');
                    return;
                }
                this.$emit('save', this.localDashboard);
            }
        },
        validate() {
            return this.$refs.dashboardForm.validate();
        },
        resetValidation() {
            if (this.$refs.dashboardForm) {
                this.$refs.dashboardForm.resetValidation();
            }
        },
        openSqlQueryDialog() {
            // Sync sqlQuery to queryText for the dialog
            this.sqlQueryEditorProps.queryText = this.localDashboard.config.sqlQuery || '';
            
            const childComponent = this.$refs.sqlQueryDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        }
    },
    mounted() {
        // Initialize editor props with current SQL query value
        this.sqlQueryEditorProps.queryText = this.localDashboard.config.sqlQuery || '';
    }
}
</script>

<style lang="scss" scoped>
.btn-expand-textarea {
    position: absolute;
    bottom: 5px;
    right: 5px;
    z-index: 1;
    font-size: 12px;
    width: 40px;
    height: 40px;
}
</style>
