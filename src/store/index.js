import { createStore } from 'vuex';
import VuexPersistence from 'vuex-persist';
import { loadDataFlow } from '@/js/dataFlowFunctions.js';
import { resetSessionTimer } from '@/sessionService';

// Setup Vue store persist when page refreshes
const vuexLocal = new VuexPersistence({
    storage: window.localStorage,
    reducer: (state) => ({
        csrfToken: state.csrfToken,
        envParameters: state.envParameters,
        auth: state.auth,
        isAuthenticated: state.isAuthenticated,
        showSessionWarning: state.showSessionWarning,
        theme: state.theme,
        leftBarOpen: state.leftBarOpen,
        rightBarOpen: state.rightBarOpen,
        projects: state.projects,
        projectType: state.projectType,
        projectName: state.projectName,
        projectVersion: state.projectVersion,
        projectDescription: state.projectDescription,
        dataFlows: state.dataFlows,
        credentials: state.credentials,
        vueFlowInstanceId: state.vueFlowInstanceId,
        dataFlowName: state.dataFlowName,
        dataFlowOriginalVersionId: state.dataFlowOriginalVersionId,
        dataFlowEnvVars: state.dataFlowEnvVars,
        dataFlowSettings: state.dataFlowSettings,
        dataFlowApiSettings: state.dataFlowApiSettings,
        roleData: state.roleData,
        projectId: state.projectId,
        showJiraTracking: state.showJiraTracking,
        documentationGeneration: state.documentationGeneration,
        agentThreadId: state.agentThreadId,
        agentChatMessages: state.agentChatMessages
    }),
});

export default createStore({
    state: {
        csrfToken: '',
        envParameters: {},
        isLoading: false,
        isChatLoading: false,
        isExecuting: false,
        theme: 'dark',
        leftBarOpen: false,
        rightBarOpen: false,
        projects: [],
        projectType: '',
        projectName: '',
        projectVersion: '',
        projectDescription: '',
        dataFlows: [],
        credentials: [],
        vueFlowInstanceId: '',
        dataFlowName: '',
        dataFlowDescription: '',
        dataFlowNodeId: 0,
        dataFlowEnvVars: {},
        dataFlowSettings: {},
        dataFlowApiSettings: {},
        selectedNodeIds: [],
        selectedNode: null,
        executionResults: {},
        executionSkips: {},
        selectedExecutionFlow: '',
        selectedExecutionResult: '',
        auth: {},
        isAuthenticated: false,
        showSessionWarning: false,
        roleData: {},
        dataFlowUpdatedAt: '',
        dataFlowOriginalVersionId: null, // Store original version ID for conflict detection
        overrideDataFlow: false,
        projectId: '',
        monacoSuggestions: null,
        dataflowLockedBy: '',
        documentationGeneration: {
            isGenerating: false,
            jobId: null,
            jobStatus: null,
            projectName: null,
            projectVersion: null,
            startTime: null,
            documentationReady: false // Flag to notify DocumentationView
        },
        userStoriesGeneration: {
            isGenerating: false,
            jobId: null,
            jobStatus: null,
            projectName: null,
            projectVersion: null,
            startTime: null,
            userStoriesReady: false // Flag to notify DocumentationView
        },
        lineageGeneration: {
            isGenerating: false,
            jobId: null,
            jobStatus: null,
            projectName: null,
            projectVersion: null,
            startTime: null,
            lineageReady: false // Flag to notify DocumentationView
        },
        agentThreadId: null,
        agentChatMessages: [{
            type: "assistant",
            content: "Hello! How can I help you today?",
            timestamp: new Date()
        }],
        draftDataFlows: {}, // Session-based drafts: { 'projectName_projectVersion_dataFlowName': { data, timestamp } }
        hasUnsavedChanges: false, // Tracks if current dataflow has unsaved changes
        canvasResetTrigger: 0, // Counter to trigger canvas reset (incremented to force reactivity)
        toolbarPreferences: {
            visibleButtons: ['run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 'envVars', 'settings', 'apiSettings', 'delete'],
            buttonOrder: ['run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 'envVars', 'settings', 'apiSettings', 'delete']
        },
        // Alert state for global notifications
        showSuccessAlert: false,
        successAlertText: '',
        showValidationAlert: false,
        validationAlertText: '',
        // Optional fields configuration for the project
        optionalFieldsConfig: null
    },
    getters: {
        getLoading: (state) => state.isLoading,
        getChatLoading: (state) => state.isChatLoading,
        getExecuting: (state) => state.isExecuting,
        getProjectDetails: (state) => {
            return {
                type: state.projectType,
                name: state.projectName,
                version: state.projectVersion,
                description: state.projectDescription
            };
        },
        getDataFlowDetails: (state) => {
            return {
                name: state.dataFlowName,
                description: state.dataFlowDescription
            };
        },
        getDataFlowId: (state) => {
            state.dataFlowNodeId += 1;
            return `dndnode_${ state.dataFlowNodeId }`;
        },
        getCredentialsList: (state) => (type) => {
            return state.credentials.filter((c) => c.type === type).map((c) => {
                return {
                    title: c.name,
                    value: c.name
                };
            });
        },
        getSelectedNodeId: (state) => (state.selectedNode || {}).id || '',
        getSelectedNodeType: (state) => (state.selectedNode || {}).type || '',
        getSelectedNodeProps: (state) => ((state.selectedNode || {}).data || {}).props || {},
        getSelectedNodeInputs: (state) => ((state.selectedNode || {}).data || {}).inputNodes || [],
        getExistingColumnMapping: (state) => {
            const cmArray = (((state.selectedNode || {}).data || {}).props || {}).columnMapping || [];
            return cmArray.filter((x) => x.existing).reduce((obj, cm) => {
                obj[cm.source] = cm;
                return obj;
            }, {});
        },
        getNewColumnMapping: (state) => {
            const cmArray = (((state.selectedNode || {}).data || {}).props || {}).columnMapping || [];
            return cmArray.filter((x) => x.include && !x.existing);
        },
        getExecutionResults: (state) => {
            const dataflowName = state.dataFlowName;
            return state.executionResults[dataflowName] || {};
        },
        getExecutionResultColumns: (state) => (nodeId) => {
            const dataflowName = state.dataFlowName;
            const executionResults = state.executionResults[dataflowName] || {};
            return (executionResults[nodeId] || {}).headers || [];
        },
        getExecutionResultAttributes: (state) => (sourceNode) => {
            const dataflowName = state.dataFlowName;
            const executionResults = state.executionResults[dataflowName] || {};
            const columns = (executionResults[sourceNode.id] || {}).headers || [];
            
            return columns.map(column => {
                // Remove square brackets if present
                const cleanedColumn = column.replace(/[\[\]]/g, '');

                // Split the column by the dot character
                const parts = cleanedColumn.split('.');

                let entity, attribute;
                if (parts.length === 2) {
                    [entity, attribute] = parts;
                } else {
                    entity = sourceNode.alias;
                    attribute = cleanedColumn;
                }

                return {
                    name: `[${entity}.${attribute}]`,
                    value: {
                        entity,
                        attribute
                    }
                };
            });
        },
        getExecutionData: (state) => {
            const dataflowName = state.dataFlowName;
            const executionResults = state.executionResults[dataflowName] || {};
            const nodeId = (state.selectedNode || {}).id || '';
            const currentNodeResults = executionResults[nodeId] || {};
            return currentNodeResults.data || [];
        },
        getUserData: (state) => state.auth || {},
        getRoleData: (state) => state.roleData,
        getAgentThreadId: (state) => state.agentThreadId,
        getAgentChatMessages: (state) => state.agentChatMessages,
        getOptionalFieldsConfig: (state) => state.optionalFieldsConfig
    },
    mutations: {
        setCsrfToken: (state, csrfToken) => {
            state.csrfToken = csrfToken;
        },
        setEnvParameters: (state, envParameters) => {
            state.envParameters = envParameters;
        },
        setAuthentication: (state, authData) => {
            state.auth = authData;
        },
        authenticate(state, payload) {
            state.isAuthenticated = payload.isAuthenticated;
        },
        setLoading: (state, isLoading) => {
            state.isLoading = isLoading;
        },
        setChatLoading: (state, isChatLoading) => {
            state.isChatLoading = isChatLoading;
        },
        setExecuting: (state, isExecuting) => {
            state.isExecuting = isExecuting;
        },
        resetStoreData: (state) => {
            state.leftBarOpen = false;
            state.rightBarOpen = false;
            state.projects = [];
            state.projectType = '';
            state.projectName = '';
            state.projectVersion = '';
            state.projectDescription = '';
            state.dataFlows = [];
            state.vueFlowInstanceId = '';
            state.dataFlowName = '';
            state.dataFlowDescription = '';
            state.dataFlowNodeId = 0;
            state.dataFlowEnvVars = {};
            state.dataFlowSettings = {};
            state.dataFlowApiSettings = {};
            state.selectedNode = null;
            state.executionResults = {};
            state.executionSkips = {};
            state.selectedExecutionFlow = '';
            state.selectedExecutionResult = '';
            state.showSessionWarning = false;
            state.roleData = {};
            state.dataFlowUpdatedAt = '';
            state.dataFlowOriginalVersionId = null;
            state.overrideDataFlow = false;
            state.projectId = '';
            state.agentThreadId = null;
            state.agentChatMessages = [{
                type: "assistant",
                content: "Hello! How can I help you today?",
                timestamp: new Date()
            }];
            state.draftDataFlows = {};
            state.hasUnsavedChanges = false;
        },
        resetAuthData: (state) => {
            state.auth = {};
            state.isAuthenticated = false;
        },
        toggleLeftBar: (state) => {
            state.leftBarOpen = !state.leftBarOpen;
        },
        toggleRightBar: (state) => {
            state.rightBarOpen = !state.rightBarOpen;
        },
        setTheme: (state, theme) => {
            state.theme = theme;
        },
        setAgentThreadId: (state, threadId) => {
            state.agentThreadId = threadId;
            // Clear chat messages when thread changes
            if (!threadId) {
                state.agentChatMessages = [{
                    type: "assistant",
                    content: "Hello! How can I help you today?",
                    timestamp: new Date()
                }];
            }
        },
        setAgentChatMessages: (state, messages) => {
            state.agentChatMessages = messages;
        },
        addAgentChatMessage: (state, message) => {
            state.agentChatMessages.push(message);
        },
        updateAgentChatMessage: (state, { index, message }) => {
            if (index >= 0 && index < state.agentChatMessages.length) {
                state.agentChatMessages.splice(index, 1, message);
            }
        },
        removeAgentChatMessage: (state, index) => {
            if (index >= 0 && index < state.agentChatMessages.length) {
                state.agentChatMessages.splice(index, 1);
            }
        },
        clearAgentChat: (state) => {
            state.agentChatMessages = [{
                type: "assistant",
                content: "Hello! How can I help you today?",
                timestamp: new Date()
            }];
        },
        setProjectList: (state, projects) => {
            state.projects = projects;
        },
        setProject: (state, project) => {
            state.leftBarOpen = true;
            state.rightBarOpen = false;
            state.projectType = project.type;
            state.projectName = project.name;
            state.projectVersion = project.version;
            state.projectDescription = project.description;
            state.dataFlows = [];
            state.dataFlowName = '';
            state.dataFlowDescription = '';
            state.dataFlowNodeId = 0;
            state.dataFlowEnvVars = {};
            state.dataFlowSettings = {};
            state.dataFlowApiSettings = {};
            state.selectedNode = null;
            state.executionResults = {};
            state.executionSkips = {};
            state.selectedExecutionFlow = '';
            state.selectedExecutionResult = '';
            state.projectId = project._id;
            // Load project-specific optional fields configuration
            state.optionalFieldsConfig = project.optionalFieldsConfig || null;
        },
        setProjectDescription: (state, description) => {
            state.projectDescription = description;
        },
        clearProject: (state, project) => {
            if (!project || (project.type.toLowerCase() === state.projectType.toLowerCase() && project.name === state.projectName && project.version === state.projectVersion)) {
                state.leftBarOpen = false;
                state.rightBarOpen = false;
                state.projectType = '';
                state.projectName = '';
                state.projectVersion = '';
                state.projectDescription = '';
                state.dataFlows = [];
                state.dataFlowName = '';
                state.dataFlowDescription = '';
                state.dataFlowNodeId = 0;
                state.dataFlowEnvVars = {};
                state.dataFlowSettings = {};
                state.dataFlowApiSettings = {};
                state.selectedNode = null;
                state.executionResults = {};
                state.executionSkips = {};
                state.selectedExecutionFlow = '';
                state.selectedExecutionResult = '';
                // Clear project-specific optional fields configuration
                state.optionalFieldsConfig = null;
            }
        },
        setDataFlowsList: (state, dataFlows) => {
            state.dataFlows = dataFlows;
            state.dataFlowName = '';
            state.dataFlowDescription = '';
            state.dataFlowNodeId = 0;
            state.dataFlowEnvVars = {};
            state.dataFlowSettings = {};
            state.dataFlowApiSettings = {};
            state.leftBarOpen = true;
        },
        setDataFlow: async (state, dataFlow) => {
            // Check if there's a draft for this dataflow
            const draftKey = `${state.projectName}_${state.projectVersion}_${dataFlow.name}`;
            const draft = state.draftDataFlows[draftKey];

            // Store data flow description
            state.dataFlowDescription = dataFlow.description;

            // Add data to Vue Flow instance - use draft if available
            let flowData;
            if (draft && draft.data) {
                // Use draft data if it exists
                flowData = draft.data;
            } else if (dataFlow.data && dataFlow.data.flow) {
                // Otherwise use the saved data from backend
                flowData = JSON.parse(dataFlow.data.flow);
            }
            
            // Await loadDataFlow to ensure it completes before continuing
            loadDataFlow(flowData, dataFlow.reformat);
            // Calculate max node ID from existing nodes (dynamic calculation for robustness)
            const { calculateMaxNodeId } = require('@/js/dataFlowFunctions.js');
            const maxNodeId = flowData && flowData.nodes ? calculateMaxNodeId(flowData.nodes) : 0;
            state.dataFlowNodeId = maxNodeId;

            // Store data flow name
            state.dataFlowName = dataFlow.name;

            // Store the data flow env vars
            state.dataFlowEnvVars = dataFlow.data?.envVars || {};

            // Store the original version ID for conflict detection (only from backend, not draft)
            if (dataFlow.versionId && !draft) {
                // Store the original version ID when loading from backend
                state.dataFlowOriginalVersionId = dataFlow.versionId;
            }

            // Store the data flow settings 
            state.dataFlowSettings = dataFlow.data?.settings || {
                flowType: state.projectType,
                executionEngineType: state.projectType?.toLowerCase() === 'rules' ? 'javascript' : 'alasql',
                executionEngineLevel: 'node',
                hideEdgeRemoval: true,
                nodeLabelType: 'nodeName'
            };

            // Store the data flow API settings
            state.dataFlowApiSettings = dataFlow.data?.apiSettings || {};

            // Clear selected node
            state.selectedNode = null;

            // Clear execution results
            state.executionResults = {};
            state.executionSkips = {};
            state.selectedExecutionFlow = '';
            state.selectedExecutionResult = '';

            if(dataFlow.updatedAt) state.dataFlowUpdatedAt = dataFlow.updatedAt;

            if(dataFlow._id) state.dataFlowId = dataFlow._id;

            state.dataflowLockedBy = dataFlow.lockedBy;

            // Set unsaved changes flag if draft exists
            // But don't set it if we're reloading the same dataflow (prevents false positives)
            if (draft && draft.data) {
                state.hasUnsavedChanges = true;
            } else {
                state.hasUnsavedChanges = false;
            }
        },
        setUpdatedAt: (state, dataFlow) => {
            if(dataFlow.updatedAt) state.dataFlowUpdatedAt = dataFlow.updatedAt;
        },
        setDataFlowDescription: (state, description) => {
            state.dataFlowDescription = description;
        },
        setDataFlowEnvVars: (state, vars) => {
            state.dataFlowEnvVars = vars;
        },
        setDataflowUpdatedAt: (state, updatedAt) => {
            state.dataFlowUpdatedAt = updatedAt;
        },
        setDataFlowSettings: (state, settings) => {
            state.dataFlowSettings = settings;
        },
        setDataFlowApiSettings: (state, apiSettings) => {
            state.dataFlowApiSettings = apiSettings;
        },
        clearDataFlow: (state, dataFlowName) => {
            if (state.dataFlowName == dataFlowName) {
                state.dataFlowName = '';
                state.dataFlowDescription = '';
                state.dataFlowNodeId = 0;
                state.dataFlowEnvVars = {};
                state.dataFlowSettings = {};
                state.dataFlowApiSettings = {};
                state.selectedNode = null;
                state.executionResults = {};
                state.executionSkips = {};
                state.selectedExecutionFlow = '';
                state.selectedExecutionResult = '';
                state.rightBarOpen = false;
                state.hasUnsavedChanges = false;
                state.dataFlowOriginalVersionId = null;
            }
        },
        setCredentialsList: (state, credentials) => {
            state.credentials = credentials;
        },
        setSelectedNodeIds: (state, nodes) => {
            state.selectedNodeIds = nodes.map((x) => x.id);
        },
        setSelectedNode: (state, selectedNode) => {
            state.selectedNode = selectedNode;
            state.rightBarOpen = true;
            const currExecutionResults = state.executionResults[state.dataFlowName];
            if (currExecutionResults && currExecutionResults[selectedNode.id]) {
                state.selectedExecutionFlow = state.dataFlowName;
                state.selectedExecutionResult = selectedNode.id;
            }
        },
        clearSelectedNode: (state, nodeId) => {
            if (state.selectedNode) {
                if (!nodeId || state.selectedNode.id == nodeId) {
                    state.selectedNode = {};
                    state.selectedNodeIds = [];
                }
            }
        },
        setVueFlowInstanceId: (state, vueFlowInstanceId) => {
            state.vueFlowInstanceId = vueFlowInstanceId

            // Clear selected node
            state.selectedNode = null;
        },
        addExecutionResult: (state, result) => {
            if (!state.executionResults) {
                state.executionResults = {};
            }

            const dataFlowName = result.dataFlowName;
            if (!state.executionResults[dataFlowName]) {
                state.executionResults[dataFlowName] = {};
            }

            if (result.success) {
                state.executionResults[dataFlowName][result.nodeId] = result.data;
                state.executionResults[dataFlowName][result.nodeId].success = true;
                state.executionResults[dataFlowName][result.nodeId].page = 1;
                state.executionResults[dataFlowName][result.nodeId].pageCount = Math.ceil(result.data.length / 10);
            } else {
                state.executionResults[dataFlowName][result.nodeId] = result;
            }
        },
        addExecutionSkip: (state, nodeId) => {
            state.executionSkips[nodeId] = true;
        },
        setSelectedExecutionResult: (state, nodeId) => {
            state.selectedExecutionFlow = state.dataFlowName;
            state.selectedExecutionResult = nodeId;
        },
        updateSelectedExecutionResult: (state, nodeId) => {
            state.selectedExecutionResult = nodeId;
        },
        clearExecutionResults: (state) => {
            state.executionResults = {};
            state.executionSkips = {};
            state.selectedExecutionFlow = '';
            state.selectedExecutionResult = '';
        },
        setShowSessionWarning(state, payload) {
            state.showSessionWarning = payload;
        },
        setRoleData: (state, role) => {
            state.roleData = role;
        },
        setOverrideDf: (state, overrideDataFlow) => {
            state.overrideDataFlow = overrideDataFlow
        },
        clearOriginalVersionId: (state) => {
            state.dataFlowOriginalVersionId = null;
        },
        setMonacoSuggestions: (state, suggestions) => {
            state.monacoSuggestions = suggestions;
        }, 
        setShowJiraTracking: (state, payload) => {
            state.showJiraTracking = payload;
        },
        setDataflowLockedBy: (state, payload) => {
            state.dataflowLockedBy = payload;
        },
        setDraftDataFlow: async (state, dataFlow) => {
            // Update data flow description
            state.dataFlowDescription = dataFlow.description;

            // Add data to Vue Flow instance
            let flowData;
            if (dataFlow.data && dataFlow.data.flow) {
                flowData = JSON.parse(dataFlow.data.flow);
            }
            loadDataFlow(flowData, true); // Force refresh with reformat
            
            // Calculate max node ID from existing nodes (dynamic calculation for robustness)
            const { calculateMaxNodeId } = require('@/js/dataFlowFunctions.js');
            const maxNodeId = flowData && flowData.nodes ? calculateMaxNodeId(flowData.nodes) : 0;
            state.dataFlowNodeId = maxNodeId;

            // Store data flow name
            state.dataFlowName = dataFlow.name;

            // Store the data flow env vars
            state.dataFlowEnvVars = dataFlow.data?.envVars || {};

            // Store the data flow settings 
            state.dataFlowSettings = dataFlow.data?.settings || {
                flowType: state.projectType,
                executionEngineType: state.projectType?.toLowerCase() === 'rules' ? 'javascript' : 'alasql',
                executionEngineLevel: 'node',
                nodeLabelType: 'nodeName'
            };

            // Store the data flow API settings
            state.dataFlowApiSettings = dataFlow.data?.apiSettings || {};

            // Store updated timestamp
            if(dataFlow.updatedAt) state.dataFlowUpdatedAt = dataFlow.updatedAt;
        },
        setDocumentationGeneration: (state, payload) => {
            state.documentationGeneration = {
                isGenerating: payload.isGenerating,
                jobId: payload.jobId,
                jobStatus: payload.jobStatus || null,
                projectName: payload.projectName,
                projectVersion: payload.projectVersion,
                startTime: payload.startTime || Date.now()
            };
        },
        updateDocumentationStatus: (state, jobStatus) => {
            if (state.documentationGeneration.isGenerating) {
                state.documentationGeneration.jobStatus = jobStatus;
            }
        },
        clearDocumentationGeneration: (state) => {
            state.documentationGeneration = {
                isGenerating: false,
                jobId: null,
                jobStatus: null,
                projectName: null,
                projectVersion: null,
                startTime: null,
                documentationReady: false
            };
        },
        setDocumentationReady: (state, status) => {
            state.documentationGeneration.documentationReady = status;
        },
        setUserStoriesGeneration: (state, payload) => {
            state.userStoriesGeneration = {
                isGenerating: payload.isGenerating,
                jobId: payload.jobId,
                jobStatus: payload.jobStatus || null,
                projectName: payload.projectName,
                projectVersion: payload.projectVersion,
                startTime: payload.startTime || Date.now()
            };
        },
        updateUserStoriesStatus: (state, jobStatus) => {
            if (state.userStoriesGeneration.isGenerating) {
                state.userStoriesGeneration.jobStatus = jobStatus;
            }
        },
        clearUserStoriesGeneration: (state) => {
            state.userStoriesGeneration = {
                isGenerating: false,
                jobId: null,
                jobStatus: null,
                projectName: null,
                projectVersion: null,
                startTime: null,
                userStoriesReady: false
            };
        },
        setUserStoriesReady: (state, status) => {
            state.userStoriesGeneration.userStoriesReady = status;
        },
        setLineageGeneration: (state, payload) => {
            state.lineageGeneration = {
                isGenerating: payload.isGenerating,
                jobId: payload.jobId || null,
                jobStatus: payload.jobStatus || null,
                projectName: payload.projectName,
                projectVersion: payload.projectVersion,
                startTime: payload.startTime || Date.now()
            };
        },
        updateLineageStatus: (state, jobStatus) => {
            if (state.lineageGeneration.isGenerating) {
                state.lineageGeneration.jobStatus = jobStatus;
            }
        },
        clearLineageGeneration: (state) => {
            state.lineageGeneration = {
                isGenerating: false,
                jobId: null,
                jobStatus: null,
                projectName: null,
                projectVersion: null,
                startTime: null,
                lineageReady: false
            };
        },
        setLineageReady: (state, status) => {
            state.lineageGeneration.lineageReady = status;
        },
        saveDraftDataFlow: (state, { projectName, projectVersion, dataFlowName, flowData }) => {
            const draftKey = `${projectName}_${projectVersion}_${dataFlowName}`;
            state.draftDataFlows[draftKey] = {
                data: flowData,
                timestamp: Date.now()
            };
            state.hasUnsavedChanges = true;
        },
        loadDraftDataFlow: (state, { projectName, projectVersion, dataFlowName }) => {
            const draftKey = `${projectName}_${projectVersion}_${dataFlowName}`;
            return state.draftDataFlows[draftKey];
        },
        clearDraftDataFlow: (state, { projectName, projectVersion, dataFlowName }) => {
            const draftKey = `${projectName}_${projectVersion}_${dataFlowName}`;
            delete state.draftDataFlows[draftKey];
            state.hasUnsavedChanges = false;
        },
        clearAllDrafts: (state) => {
            state.draftDataFlows = {};
            state.hasUnsavedChanges = false;
        },
        setUnsavedChanges: (state, hasChanges) => {
            state.hasUnsavedChanges = hasChanges;
        },
        triggerCanvasReset: (state) => {
            // Increment counter to trigger reactivity in canvas watcher
            state.canvasResetTrigger++;
        },
        setToolbarPreferences: (state, preferences) => {
            state.toolbarPreferences = preferences;
        },
        setSuccessAlert: (state, { text, show }) => {
            state.successAlertText = text;
            state.showSuccessAlert = show;
        },
        setValidationAlert: (state, { text, show }) => {
            state.validationAlertText = text;
            state.showValidationAlert = show;
        },
        setOptionalFieldsConfig: (state, config) => {
            state.optionalFieldsConfig = config;
        }
    },
    actions: {
        login({ commit }, userCredentials) {
            commit('resetStoreData');
            commit('setAuthentication', userCredentials);
            commit('authenticate', { isAuthenticated: true });
            commit('clearAllDrafts'); // Clear drafts on new session
        },
        logout({ commit }) {
            commit('authenticate', { isAuthenticated: false });
            commit('clearDocumentationGeneration');
            commit('clearUserStoriesGeneration');
            commit('clearLineageGeneration');
            commit('resetStoreData');
            commit('clearAllDrafts'); // Clear drafts on logout
            resetSessionTimer();
        },
        sessionTimeout({ commit }) {
            commit('logout');
        },
        showSessionWarning({ commit }) {
            commit('setShowSessionWarning', true);
        },
        hideSessionWarning({ commit }) {
            commit('setShowSessionWarning', false);
        },
        displaySuccessAlert({ commit }, { message, duration = 2000 }) {
            commit('setSuccessAlert', { text: message, show: true });
            setTimeout(() => {
                commit('setSuccessAlert', { text: '', show: false });
            }, duration);
        },
        displayValidationAlert({ commit }, { message, duration = 2000 }) {
            commit('setValidationAlert', { text: message, show: true });
            setTimeout(() => {
                commit('setValidationAlert', { text: '', show: false });
            }, duration);
        },
        // Action to restore optional fields config for current project
        async restoreOptionalFieldsConfig({ commit, state }) {
            if (state.projectName && state.projectVersion && state.optionalFieldsConfig === null) {
                try {
                    const klcService = await import('@/klcService');
                    const res = await klcService.default.getProjectList();
                    if (res.success) {
                        const project = res.data.find(p => 
                            p.name === state.projectName && 
                            p.version === state.projectVersion
                        );
                        if (project && project.optionalFieldsConfig !== undefined) {
                            commit('setOptionalFieldsConfig', project.optionalFieldsConfig);
                        }
                    }
                } catch (error) {
                    console.warn('Failed to restore optionalFieldsConfig:', error);
                }
            }
        }
    },
    modules: {},
    plugins: [vuexLocal.plugin]
});