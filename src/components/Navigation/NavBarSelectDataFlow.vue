<template>
<v-card>
    <v-card-text>
        <div class="project-header">
            <div>
                <h3 data-cy="project-title">{{ projectName }}</h3>
            </div>
        </div>
        <h5>Type: {{ projectType }}</h5>
        <h5>Version: {{ projectVersion }}</h5>
        <div>
        <div class="description-container">
            <h5 class="description-title">Description: {{ projectDescription }}</h5>
        </div>
    </div>
    </v-card-text>
</v-card>

<v-divider></v-divider>
<v-list class="pa-4" density="compact">
    <v-list-subheader>
        <span v-if="projectType === 'Rules'">Existing Rules Flows</span>
        <span v-if="projectType !== 'Rules'">Existing Data Flows</span>
        <v-tooltip v-if="canCreate" text="Add Data Flow">
            <template v-slot:activator="{ props }">
                <v-btn data-cy="create-dataflow-btn" class="mx-2"  v-bind="props" @click="openAddFlowDialog()" variant="text">
                    <v-icon>mdi-plus-circle-outline</v-icon>
                </v-btn>
            </template>
        </v-tooltip>
        <v-tooltip text="More Options" v-if="canDownload">
            <template v-slot:activator="{ props }">
                <v-btn class="btn-more-options" v-bind="props" variant="text">
                    <v-icon>mdi-dots-vertical</v-icon>
                    <v-menu activator="parent" location="bottom">
                        <v-list>
                            <v-list-item class="px-4 mx-2" density="compact" @click="openOptionalFieldsDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-cog-outline</v-icon>
                                </template>
                                <v-list-item-title>Configure Optional Fields</v-list-item-title>
                            </v-list-item>
                            <v-list-item class="px-4 mx-2" density="compact" @click="openEditDescriptionDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-pencil-outline</v-icon>
                                </template>
                                <v-list-item-title>Edit Project Description</v-list-item-title>
                            </v-list-item>
                            <v-list-item class="px-4 mx-2" density="compact" @click="openSelectDownloadOptionDialog">
                                <template v-slot:prepend>
                                    <v-icon>mdi-download-outline</v-icon>
                                </template>
                                <v-list-item-title>Download Project</v-list-item-title>
                            </v-list-item>
                        </v-list>
                    </v-menu>
                </v-btn>
            </template>
        </v-tooltip>
    </v-list-subheader>
    <v-list-item class="border-sm my-2" v-for="(flow, i) in dataFlows" :key="i" color="primary" @click="loadDataFlow(flow)">
        <template v-slot:prepend>
            <v-icon icon="mdi-sitemap"></v-icon>
        </template>
        <v-list-item-title class="cy-dataflow-test">{{ flow.name }}</v-list-item-title>
        <v-list-item-subtitle>{{ flow.description }}</v-list-item-subtitle>
    </v-list-item>
    <v-list-item class="border-sm my-2" v-if="dataFlows.length == 0">
        <v-sheet v-if="projectType === 'Rules'">
            <v-list-item-title>No Rules Flows Found</v-list-item-title>
            <v-list-item-subtitle>Try creating a new rules flow.</v-list-item-subtitle>
        </v-sheet>
        <v-sheet v-if="projectType !== 'Rules'">
            <v-list-item-title>No Data Flows Found</v-list-item-title>
            <v-list-item-subtitle>Try creating a new data flow.</v-list-item-subtitle>
        </v-sheet>
    </v-list-item>
</v-list>
<DialogAddDataFlow ref="addFlowDialog" />
<DialogDownloadProject ref="projectDownloadDialog" />
<DialogEditDescriptions ref="editDescriptionDialog" />
<DialogOptionalFieldsConfig ref="optionalFieldsDialog" />
</template>

<script>
import klcService from '@/klcService';
import DialogAddDataFlow from '@/components/Dialogs/DialogAddDataFlow';
import DialogDownloadProject from '@/components/Dialogs/DialogDownloadProject';
import DialogEditDescriptions from '@/components/Dialogs/DialogEditDescriptions';
import DialogOptionalFieldsConfig from '@/components/Dialogs/DialogOptionalFieldsConfig.vue';

export default {
    name: 'NavBarSelectDataFlow',
    components: {
        DialogAddDataFlow,
        DialogDownloadProject,
        DialogEditDescriptions,
        DialogOptionalFieldsConfig
    },
    data: () => ({
      downloadItems: [
        { title: 'JSON' },
        { title: 'YAML' },
        { title: 'PySpark' }
      ],
      showInput: false
    }),
    methods: {
        async loadDataFlow(flow) {
            const { projectName, projectVersion, dataFlowName, vueFlowInstanceId } = this.$store.state;
            
            // Don't reload if this dataflow is already loaded with data
            if (dataFlowName === flow.name && vueFlowInstanceId) {
                return;
            }
            
            const res = await klcService.getDataFlow(projectName, projectVersion, flow.name)
            if (res.success) {
                this.$store.commit('setDataFlow', res.data);
            } else {
                alert('Backend error getting data flow');
            }
        },
        openAddFlowDialog(_id = "", dataFlowName = "", flowDescription = "", editFlow = false) {
            const childComponent = this.$refs.addFlowDialog;
            if (childComponent && childComponent.openAddFlowDialog) {
                childComponent.openAddFlowDialog(_id, dataFlowName, flowDescription, editFlow);
            }
        },
        openSelectDownloadOptionDialog() {
            const childComponent = this.$refs.projectDownloadDialog;
            if (childComponent && childComponent.openSelectDownloadOptionDialog) {
                childComponent.openSelectDownloadOptionDialog();
            }
        },
        toggleInput() {
            this.showInput = !this.showInput;
        },
        async saveDescription() {
            console.log("this.projectDescription", this.projectDescription)
            const { projectName, projectId } = this.$store.state;
            const res = await klcService.updateProject(projectName, projectId, { description: this.projectDescription });
            if (res.success) {
                this.$store.commit('setProjectDescription', res.data.description);
                this.toggleInput();
            } else {
                alert('Backend error getting data flow');
            }
        },
        openEditDescriptionDialog() {
            const childComponent = this.$refs.editDescriptionDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        },
        openOptionalFieldsDialog() {
            const childComponent = this.$refs.optionalFieldsDialog;
            if (childComponent && childComponent.openDialog) {
                childComponent.openDialog();
            }
        }
    },
    computed: {
        projectType() {
            return this.$store.state.projectType;
        },
        projectName() {
            return this.$store.state.projectName;
        },
        projectVersion() {
            return this.$store.state.projectVersion;
        },
        projectDescription: {
            get() {
                return this.$store.state.projectDescription;
            },
            set(value) {
                this.$store.commit('setProjectDescription', value);
            }
        },
        dataFlows() {
            return this.$store.state.dataFlows || [];
        },
        canDownload() {
            return this.$store.getters.getUserData.entitlements ? this.$store.getters.getUserData.entitlements.downloadProject : true
        },
        canCreate() {
            return this.$store.getters.getUserData.entitlements ? this.$store.getters.getUserData.entitlements.createProject : true
        },
        canDelete() {
            return this.$store.getters.getUserData.entitlements ? this.$store.getters.getUserData.entitlements.deleteProject : true
        }
    },
}
</script>

<style lang="scss" scoped> 
.btn-more-options {
    position: absolute;
    right: 16px;
}

.project-desc-buttons {
    // font-size: smaller;
    height: auto;
    width: 0px;
    margin-left: 135px; 
}

.description-container {
    display: flex;           
    align-items: center;     
    gap: 10px;    
    height: auto;           
}

.description-title {
    margin: 0;      
    line-height: 1.2;         
    white-space: normal;
    word-wrap: break-word;
    word-break: break-word;
    overflow-wrap: break-word;  
}

.project-header {
    display: flex;
    align-items: center;
    gap: 10px;

    h2, h3 {
        line-height: 1.2;
        margin-bottom: 8px;
    }
}
</style>