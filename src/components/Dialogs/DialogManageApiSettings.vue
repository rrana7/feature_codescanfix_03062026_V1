<template>
<v-dialog data-cy="api-settings-dialog" v-model="isDialogOpen" max-width="900px">
    <v-card class="pa-4">
        <v-card-title>
            <span class="text-h5">API Settings</span>
        </v-card-title>
        <v-card-subtitle class="mb-6 text-wrap">
            <span>Expose this flow as an invocable REST API endpoint. When enabled, external systems can execute this flow via HTTP and receive results.</span>
        </v-card-subtitle>
        <v-card-text class="px-6 py-2">

            <!-- Toggle API on/off -->
            <v-label class="mb-1">Enable API Endpoint</v-label>
            <v-switch
                data-cy="api-enabled-toggle"
                v-model="apiEnabled"
                :label="apiEnabled ? 'Enabled' : 'Disabled'"
                color="success"
                hide-details
                class="mb-4"
                density="compact"
            ></v-switch>

            <template v-if="apiEnabled">
                <v-divider class="my-4"></v-divider>

                <!-- Endpoint Configuration -->
                <div class="mb-6">
                    <p class="text-body-1 mb-2">Endpoint Configuration</p>
                    <p class="text-body-2 text-medium-emphasis mb-4">Configure the HTTP endpoint for this flow. Only lowercase letters, numbers, and hyphens are allowed in the endpoint suffix.</p>

                    <!-- HTTP Method (read-only) -->
                    <v-label class="mb-1">HTTP Method
                        <v-tooltip text="The HTTP method used to invoke this endpoint. Currently only POST is supported.">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-text-field
                        v-model="httpMethod"
                        variant="outlined"
                        disabled
                        readonly
                        density="compact"
                        hide-details
                        class="mb-2"
                    ></v-text-field>

                    <!-- Endpoint -->
                    <v-label class="mb-1">Endpoint
                        <v-tooltip text="The URL path suffix for this API. External systems will call POST /api/invoke/{endpoint} to execute this flow.">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-text-field
                        data-cy="api-endpoint"
                        v-model="endpointSuffix"
                        variant="outlined"
                        density="compact"
                        :prefix="endpointPrefix"
                        :rules="[rules.required, rules.validEndpoint]"
                        placeholder="my-flow-name"
                        hide-details
                    ></v-text-field>
                </div>

                <v-divider class="my-6"></v-divider>

                <!-- Request Body Attributes -->
                <div class="mb-6">
                    <v-row class="ma-0" align="center">
                        <v-col class="pa-0">
                            <p class="text-body-1 mb-2">Request Body Attributes</p>
                            <p class="text-body-2 text-medium-emphasis mb-4">Define attributes that callers can pass in the request body. These will be available as environment variables during execution (referenced via <code>{{attributeName}}</code> in node properties).</p>
                        </v-col>
                    </v-row>

                    <v-table v-if="requestAttributes.length > 0" class="border-sm" density="compact">
                        <thead>
                            <tr>
                                <th class="text-left">Attribute Name</th>
                                <th class="text-left">Default Value</th>
                                <th class="text-center" width="80">Required</th>
                                <th class="text-center" width="80">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(attr, index) in requestAttributes" :key="index" class="api-attr-row">
                                <td class="py-0">
                                    <v-text-field
                                        data-cy="attr-name"
                                        class="text-api-settings"
                                        v-model="attr.name"
                                        placeholder="Attribute name"
                                        hide-details
                                        variant="text"
                                        density="compact"
                                    />
                                </td>
                                <td class="py-0">
                                    <v-text-field
                                        data-cy="attr-default"
                                        class="text-api-settings"
                                        v-model="attr.defaultValue"
                                        placeholder="Default value (optional)"
                                        hide-details
                                        variant="text"
                                        density="compact"
                                    />
                                </td>
                                <td class="text-center py-0">
                                    <v-checkbox
                                        v-model="attr.required"
                                        hide-details
                                        density="compact"
                                    ></v-checkbox>
                                </td>
                                <td class="text-center py-0">
                                    <v-btn density="compact" icon="mdi-trash-can" size="x-small" variant="plain" @click="deleteAttribute(index)"></v-btn>
                                </td>
                            </tr>
                        </tbody>
                    </v-table>

                    <v-card v-else variant="outlined" class="pa-3 text-medium-emphasis">
                        No request body attributes defined. The flow will be invoked without parameters.
                    </v-card>

                    <v-btn data-cy="add-new-attribute" class="mt-4" variant="text" prepend-icon="mdi-plus" @click="addNewAttribute" size="small" density="compact">
                        Add new attribute
                    </v-btn>
                </div>

                <v-divider class="my-6"></v-divider>

                <!-- Response Configuration -->
                <div class="mb-4">
                    <p class="text-body-1 mb-2">Response Configuration</p>
                    <p class="text-body-2 text-medium-emphasis mb-4">Choose which node results to include in the API response.</p>

                    <v-label class="mb-1">Return Results From
                        <v-tooltip text="Controls which node outputs are included in the API response. 'None' returns no data (fire-and-forget), 'All nodes' returns every node's output, 'Last node' returns only the final node, and 'Select specific nodes' lets you pick individual nodes.">
                            <template v-slot:activator="{ props }">
                                <v-icon class="ma-2 text-h6" v-bind="props">mdi-information-outline</v-icon>
                            </template>
                        </v-tooltip>
                    </v-label>
                    <v-radio-group v-model="responseType" hide-details density="comfortable" class="mb-3">
                        <v-radio label="None (no data returned)" value="none"></v-radio>
                        <v-radio label="All nodes" value="all"></v-radio>
                        <v-radio label="Last node only" value="last"></v-radio>
                        <v-radio label="Select specific nodes" value="selected"></v-radio>
                    </v-radio-group>

                    <v-select
                        v-if="responseType === 'selected'"
                        data-cy="api-response-nodes"
                        v-model="selectedResponseNodes"
                        :items="availableNodes"
                        item-title="title"
                        item-value="value"
                        label=""
                        variant="outlined"
                        density="compact"
                        multiple
                        chips
                        closable-chips
                        class="mt-2"
                    ></v-select>
                </div>
            </template>

            <v-alert class="mt-2" v-if="showValidationAlert" density="compact" :text="validationAlertText" type="error"></v-alert>
        </v-card-text>
        <v-card-actions class="pt-0">
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDialog">
                Cancel
            </v-btn>
            <v-btn data-cy="save-api-settings" variant="text" @click="saveDialog">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
import { updateDataFlowApiSettings } from '@/js/dataFlowFunctions';
import { getNodesAndEdges } from '@/js/dataFlowFunctions';
import klcService from '@/klcService';

function sanitizeEndpoint(name) {
    return (name || '')
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

export default {
    name: 'DialogManageApiSettings',
    data() {
        return {
            isDialogOpen: false,
            apiEnabled: false,
            httpMethod: 'POST',
            endpointPrefix: '/api/invoke/',
            endpointSuffix: '',
            requestAttributes: [],
            responseType: 'all',
            selectedResponseNodes: [],
            availableNodes: [],
            showValidationAlert: false,
            validationAlertText: '',
            originalSettings: null,
            rules: {
                required: v => !!v || 'Endpoint is required',
                validEndpoint: v => /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(v) || 'Only lowercase letters, numbers, and hyphens allowed (cannot start/end with hyphen)'
            }
        };
    },
    methods: {
        openDialog() {
            // Load existing API settings from store
            const apiSettings = this.$store.state.dataFlowApiSettings || {};

            this.apiEnabled = apiSettings.enabled || false;
            this.endpointSuffix = apiSettings.endpointSuffix || sanitizeEndpoint(this.$store.state.dataFlowName);
            this.requestAttributes = apiSettings.requestAttributes
                ? JSON.parse(JSON.stringify(apiSettings.requestAttributes))
                : [];
            this.responseType = apiSettings.responseType || 'all';
            this.selectedResponseNodes = apiSettings.selectedResponseNodes
                ? [...apiSettings.selectedResponseNodes]
                : [];

            // Store original settings to detect changes
            this.originalSettings = {
                enabled: this.apiEnabled,
                endpointSuffix: this.endpointSuffix,
                requestAttributes: JSON.stringify(this.requestAttributes),
                responseType: this.responseType,
                selectedResponseNodes: JSON.stringify(this.selectedResponseNodes)
            };

            // Load available nodes from the current flow
            this.loadAvailableNodes();

            this.showValidationAlert = false;
            this.validationAlertText = '';
            this.isDialogOpen = true;
        },
        closeDialog() {
            this.isDialogOpen = false;
        },
        loadAvailableNodes() {
            try {
                const { nodes } = getNodesAndEdges();
                this.availableNodes = nodes.map(node => ({
                    title: node.data?.props?.alias || node.id,
                    value: node.id
                }));
            } catch {
                this.availableNodes = [];
            }
        },
        addNewAttribute() {
            this.requestAttributes.push({
                name: '',
                defaultValue: '',
                required: false
            });
        },
        deleteAttribute(index) {
            this.requestAttributes.splice(index, 1);
        },
        async saveDialog() {
            // Validate if enabled
            if (this.apiEnabled) {
                if (!this.endpointSuffix || !this.endpointSuffix.trim()) {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Endpoint is required when API is enabled.';
                    return;
                }

                if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(this.endpointSuffix)) {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Endpoint must contain only lowercase letters, numbers, and hyphens, and cannot start/end with a hyphen.';
                    return;
                }

                // Check endpoint uniqueness against other flows
                const endpointChanged = this.originalSettings.endpointSuffix !== this.endpointSuffix.trim();
                const wasDisabled = !this.originalSettings.enabled;
                if (endpointChanged || wasDisabled) {
                    const result = await klcService.checkEndpointAvailability(
                        this.endpointSuffix.trim(),
                        this.$store.state.projectName,
                        this.$store.state.dataFlowName
                    );
                    if (!result.available) {
                        this.showValidationAlert = true;
                        const usedBy = result.usedBy ? ` (used by "${result.usedBy.flowName}" in project "${result.usedBy.projectName}")` : '';
                        this.validationAlertText = `This endpoint suffix is already in use by another flow${usedBy}.`;
                        return;
                    }
                }

                // Filter out attributes with blank names
                this.requestAttributes = this.requestAttributes.filter(attr =>
                    attr.name && attr.name.trim().length > 0
                );

                // Check for duplicate attribute names
                const attrNames = this.requestAttributes.map(a => a.name.trim());
                const uniqueNames = new Set(attrNames);
                if (attrNames.length !== uniqueNames.size) {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Duplicate attribute names are not allowed.';
                    return;
                }

                // Validate selected nodes if response type is "selected"
                if (this.responseType === 'selected' && this.selectedResponseNodes.length === 0) {
                    this.showValidationAlert = true;
                    this.validationAlertText = 'Please select at least one node for the response.';
                    return;
                }
            }

            const apiSettings = {
                enabled: this.apiEnabled,
                endpointSuffix: this.endpointSuffix.trim(),
                requestAttributes: this.requestAttributes,
                responseType: this.responseType,
                selectedResponseNodes: this.responseType === 'selected' ? this.selectedResponseNodes : []
            };

            updateDataFlowApiSettings(apiSettings);

            // Check if anything changed
            const hasChanges =
                this.originalSettings.enabled !== apiSettings.enabled ||
                this.originalSettings.endpointSuffix !== apiSettings.endpointSuffix ||
                this.originalSettings.requestAttributes !== JSON.stringify(apiSettings.requestAttributes) ||
                this.originalSettings.responseType !== apiSettings.responseType ||
                this.originalSettings.selectedResponseNodes !== JSON.stringify(apiSettings.selectedResponseNodes);

            if (hasChanges) {
                this.$store.commit('setUnsavedChanges', true);
            }

            this.isDialogOpen = false;
        }
    }
};
</script>

<style lang="scss">
.text-api-settings {
    input {
        font-size: 11pt !important;
        padding: 0 !important;
        margin: 0 !important;
    }
}
</style>
