<template>
<v-dialog data-cy="settings-modal" v-model="isDialogOpen" max-width="600px">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">Settings</span>
        </v-card-title>
        <v-card-subtitle class="mb-3 text-wrap">
            <span>Configure settings specific to the current flow. These settings affect how the flow is executed and displayed.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-1">

            <v-label class="mb-1">
                Flow Type
            </v-label>
            <v-text-field label="" class="mb-2" v-model="flowType" variant="outlined" disabled readonly density="compact"></v-text-field>

            <v-label class="mb-1">
                Execution Engine
            </v-label>
            <v-select label="" class="mb-2" v-model="executionEngineType" :items="filteredExecutionEngines" variant="outlined" clearable density="compact"></v-select>

            <v-label class="mb-1">
                Edge Removal Icon
            </v-label>
            <v-radio-group class="mb-3" v-model="hideEdgeRemoval" hide-details density="comfortable">
                <v-radio label="Hide" :value="true"></v-radio>
                <v-radio label="Show" :value="false"></v-radio>
            </v-radio-group>

            <v-label class="mb-1">
                Node-Level Labels
            </v-label>
            <v-radio-group class="mb-3" v-model="nodeLabelType" hide-details density="comfortable">
                <v-radio label="Node Name" value="nodeName"></v-radio>
                <v-radio label="Node Type" value="nodeType"></v-radio>
            </v-radio-group>
            <v-label class="mb-1">
                Jira Tracking on Save
            </v-label>
            <v-radio-group data-cy="jira-tracking" class="mb-3" v-model="showJiraTracking" hide-details density="comfortable">
                <v-radio label="On" value=true></v-radio>
                <v-radio label="Off" value=false></v-radio>
            </v-radio-group>

            <v-alert class="mt-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions class="pt-0">
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn data-cy="save-settings" variant="text" @click="saveDialog">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

    
<script>
import allowableExecutionEngines from '@/data/allowableExecutionEngines.json';

// Environment flags (Vue CLI: uses process.env.VUE_APP_*)
//Add to .env, set the fields as desired.
// VUE_APP_ENABLE_ALASQL=true
// VUE_APP_ENABLE_PYSPARK_LAMBDA=true
// VUE_APP_ENABLE_PYSPARK_GLUE=false
// VUE_APP_ENABLE_SQLITE=true
function isFlagTrue(raw) {
    if (raw === undefined || raw === null || raw === '') return true; // default ON
    return String(raw).toLowerCase() === 'true';
}

const ENGINE_ENV_MAP = {
    'alasql':         process.env.VUE_APP_ENABLE_ALASQL,
    'pyspark-lambda': process.env.VUE_APP_ENABLE_PYSPARK_LAMBDA,
    'pyspark-glue':   process.env.VUE_APP_ENABLE_PYSPARK_GLUE,
    'sqlite':         process.env.VUE_APP_ENABLE_SQLITE
};


export default {
    name: 'DialogManageSettings',
    data() {
        return {
            isDialogOpen: false,
            allowableExecutionEngines,
            filteredExecutionEngines: [],
            flowType: '',
            executionEngineType: '',
            hideEdgeRemoval: true,
            nodeLabelType: '',
            showValidationAlert: false,
            validationAlertText: '',
            showJiraTracking: true,
            // Track original values to detect changes
            originalSettings: null
        };
    },
    methods: {
        isEngineEnabled(value) {
            if (!(value in ENGINE_ENV_MAP)) return false;
            return isFlagTrue(ENGINE_ENV_MAP[value]);
        },
        async openDialog() {
            const { projectType, dataFlowSettings, showJiraTracking } = this.$store.state;
            const { flowType, executionEngineType, hideEdgeRemoval, nodeLabelType } = dataFlowSettings;
            
            this.flowType = flowType;
            this.executionEngineType = executionEngineType;
            this.hideEdgeRemoval = hideEdgeRemoval !== undefined ? hideEdgeRemoval : true;
            this.nodeLabelType = nodeLabelType;
            this.showJiraTracking = showJiraTracking;
            
            // Store original values to compare later
            this.originalSettings = {
                executionEngineType: this.executionEngineType,
                hideEdgeRemoval: this.hideEdgeRemoval,
                nodeLabelType: this.nodeLabelType,
                showJiraTracking: this.showJiraTracking
            };

            const projectTypeLower = projectType?.toLowerCase();

            // Rules projects: force single JavaScript option (no env filtering)
            if (projectTypeLower === 'rules') {
                const jsEngine = this.allowableExecutionEngines.find(x => x.value === 'javascript' && x.rulesType);
                this.filteredExecutionEngines = jsEngine ? [jsEngine] : [];
                this.executionEngineType = jsEngine ? 'javascript' : '';
                this.showValidationAlert = false;
                this.validationAlertText = '';
                this.isDialogOpen = true;
                return;
            }

            // ETL projects: env‑filtered list
            const allowedValues = ['alasql','pyspark-lambda','pyspark-glue','sqlite'];

            this.filteredExecutionEngines = this.allowableExecutionEngines
                .filter(x => x.etlType)
                .filter(x => allowedValues.includes(x.value))
                .filter(x => this.isEngineEnabled(x.value));

            // Fallback: if all flags false, still display alasql
            if (this.filteredExecutionEngines.length === 0) {
                const fallback = this.allowableExecutionEngines.find(x => x.value === 'alasql' && x.etlType);
                if (fallback) {
                    this.filteredExecutionEngines = [fallback];
                    this.executionEngineType = 'alasql';
                }
            }

            if (!this.filteredExecutionEngines.find(e => e.value === this.executionEngineType)) {
                this.executionEngineType = this.filteredExecutionEngines[0]?.value || '';
            }

            this.showValidationAlert = false;
            this.validationAlertText = '';
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        async saveDialog() {
            const executionEngineLevel = this.filteredExecutionEngines.find(x => x.value === this.executionEngineType)?.level;
            
            const settings = {
                flowType: this.flowType,
                executionEngineType: this.executionEngineType,
                executionEngineLevel,
                hideEdgeRemoval: this.hideEdgeRemoval,
                nodeLabelType: this.nodeLabelType
            };
            this.$store.commit('setDataFlowSettings', settings);
            this.$store.commit('setShowJiraTracking', this.showJiraTracking);
            
            // Only mark as having unsaved changes if something actually changed
            const hasChanges = 
                this.originalSettings.executionEngineType !== this.executionEngineType ||
                this.originalSettings.hideEdgeRemoval !== this.hideEdgeRemoval ||
                this.originalSettings.nodeLabelType !== this.nodeLabelType ||
                this.originalSettings.showJiraTracking !== this.showJiraTracking;
            
            if (hasChanges) {
                this.$store.commit('setUnsavedChanges', true);
            }
            
            this.isDialogOpen = false;
        }
    }
}
</script>