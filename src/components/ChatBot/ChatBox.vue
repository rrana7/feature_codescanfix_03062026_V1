<template>
    <div class="chatbot-content pa-4">
        <!-- Chat Messages Container -->
        <ChatMessages
            ref="chatMessages"
            :messages="chatMessages"
            :isLoading="isLoading"
            :isLightTheme="isLightTheme"
            :thinkingDots="thinkingDots"
            :getGroupedChanges="getGroupedChanges"
            @acceptChange="handleAcceptChange"
            @declineChange="handleDeclineChange"
            @acceptAll="acceptAllChanges"
            @declineAll="declineAllChanges"
        />

        <!-- Input Area -->
        <ChatInput
            v-model:userInput="userInput"
            :isLoading="isLoading"
            :isUploading="isUploading"
            :isLightTheme="isLightTheme"
            :suggestedPrompts="suggestedPrompts"
            :attachedFiles="attachedFiles"
            @sendMessage="sendMessage"
            @uploadFile="handleFileUpload"
            @removeFile="removeAttachedFile"
            @selectPrompt="selectSuggestedPrompt"
        />
    </div>
</template>

<script>
import klcService from "@/klcService";
import {
    getCurrentDataFlow,
    applyAIChangesToFlow,
    isAutoHandledProperty,
    isNodeDeletion,
    isNodeCreation
} from "@/js/dataFlowFunctions";
import { TOOL_ICONS, TOOL_LABELS } from '@/js/agentToolMappings';
import ChatMessages from './ChatMessages.vue';
import ChatInput from './ChatInput.vue';

export default {
    name: "ChatBox",
    components: {
        ChatMessages,
        ChatInput
    },
    data() {
        return {
            isUploading: false,
            userInput: "",
            attachedFiles: [],
            thinkingDots: 1,
            thinkingInterval: null,
        };
    },
    computed: {
        project() {
            return this.$store.getters.getProjectDetails;
        },
        projectName() {
            return this.$store.getters.getProjectDetails?.name;
        },
        dataFlow() {
            return this.$store.getters.getDataFlowDetails;
        },
        isLightTheme() {
            return this.$vuetify.theme.name === "light";
        },
        agentThreadId() {
            return this.$store.getters.getAgentThreadId;
        },
        chatMessages() {
            // Return messages directly - greeting is initialized in store state
            return this.$store.getters.getAgentChatMessages;
        },
        isLoading() {
            return this.$store.getters.getChatLoading;
        },
        suggestedPrompts() {
            const userMessageCount = this.chatMessages.filter(m => m.type === 'user').length;

            if (userMessageCount === 0) {
                return this.generateStaticPrompts();
            }

            const assistantMessages = this.chatMessages.filter(m => m.type === 'assistant');
            if (assistantMessages.length > 0) {
                const lastAssistant = assistantMessages[assistantMessages.length - 1];

                if (lastAssistant.suggestedQuestions && lastAssistant.suggestedQuestions.length > 0) {
                    return lastAssistant.suggestedQuestions.map(q => ({
                        text: q.text
                    }));
                }
            }

            return this.generateStaticPrompts();
        },
    },
    async created() {
        // Initialize agent thread if project is available but no thread exists
        if (this.project.name && this.project.version && !this.agentThreadId) {
            await this.initializeAgentThread();
        }
    },
    methods: {
        async initializeAgentThread() {
            try {
                const response = await klcService.startAgentConversation(
                    this.project.name,
                    this.project.version
                );

                if (response.success) {
                    this.$store.commit('setAgentThreadId', response.threadId);
                    console.log('Agent thread initialized:', response.threadId);
                } else {
                    console.error('Failed to initialize agent thread:', response.error);
                }
            } catch (error) {
                console.error('Error initializing agent thread:', error);
            }
        },
        async handleFileUpload(files) {
            if (!files || files.length === 0) {
                return;
            }

            this.isUploading = true;
            this.showError = false;

            // Convert FileList to array to prevent issues with file input reset
            const fileArray = Array.from(files);
            const newFiles = [];

            try {
                for (let i = 0; i < fileArray.length; i++) {
                    const selectedFile = fileArray[i];

                    if (
                        !selectedFile ||
                        !(selectedFile instanceof Blob || selectedFile instanceof File)
                    ) {
                        continue;
                    }

                    const fileExtension = selectedFile.name
                        .toLowerCase()
                        .split(".")
                        .pop();
                    let fileContent = null;

                    // For .docx, .xlsx, and other binary files, use the backend upload service
                    if (["docx", "xlsx", "xlsm", ".pdf"].includes(fileExtension)) {
                        const response = await klcService.uploadChatFile(
                            this.project.name,
                            this.project.version,
                            this.dataFlow.name,
                            selectedFile
                        );

                        if (response.success) {
                            fileContent = response.data.fileContent;
                        } else {
                            this.$store.commit('addAgentChatMessage', {
                                type: "assistant",
                                content: `Failed to upload ${selectedFile.name}: ${
                                    response.error || "Unknown error"
                                }`,
                                timestamp: new Date()
                            });
                            continue;
                        }
                    } else {
                        // For text-based files, use FileReader
                        try {
                            fileContent = await this.readFileAsText(selectedFile);
                        } catch (error) {
                            this.$store.commit('addAgentChatMessage', {
                                type: "assistant",
                                content: `Failed to read ${selectedFile.name}: ${error.message}`,
                                timestamp: new Date()
                            });
                            continue;
                        }
                    }

                    // Add to attached files array
                    newFiles.push({
                        fileName: selectedFile.name,
                        fileContent: fileContent,
                    });
                }

                this.attachedFiles.push(...newFiles);
            } catch (error) {
                this.$store.commit('addAgentChatMessage', {
                    type: "assistant",
                    content: "Failed to process uploaded files.",
                    timestamp: new Date()
                });
            } finally {
                this.isUploading = false;
            }
        },
        readFileAsText(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    if (file.name.endsWith(".json")) {
                        try {
                            resolve(JSON.parse(e.target.result));
                        } catch (err) {
                            reject(new Error("Invalid JSON file"));
                        }
                    } else {
                        resolve(e.target.result);
                    }
                };
                reader.onerror = () => {
                    reject(new Error("Failed to read file"));
                };
                reader.readAsText(file);
            });
        },
        async sendMessage(message) {
            const userMessage = message || this.userInput.trim();
            if (!userMessage) return;

            // Initialize agent thread if project is available but no thread exists
            if (this.project.name && this.project.version && !this.agentThreadId) {
                await this.initializeAgentThread();
            }

            // Store message with attachment metadata and content
            this.$store.commit('addAgentChatMessage', {
                type: "user",
                content: userMessage,
                timestamp: new Date(),
                attachments: this.attachedFiles.length > 0 ? this.attachedFiles.map(f => ({
                    fileName: f.fileName,
                    fileType: this.getFileType(f.fileName),
                    fileContent: f.fileContent
                })) : undefined
            });

            this.userInput = "";
            this.$store.commit('setChatLoading', true);

            this.startThinkingAnimation();

            this.$nextTick(() => {
                this.$refs.chatMessages.scrollToBottom();
            });

            // Create a placeholder for the streaming AI message
            let streamingMessageIndex = null;
            let streamingMessage = {
                type: "assistant",
                content: "",
                timestamp: new Date(),
                isStreaming: true,
                thinkingSteps: [] // Sequential array of thinking steps (tools and tokens)
            };

            try {
                // Check if there are unsaved changes (draft exists)
                const draftKey = `${this.project.name}_${this.project.version}_${this.dataFlow.name}`;
                const hasDraft = this.dataFlow.name && this.$store.state.draftDataFlows[draftKey];
                
                // Only get draft data flow if there are unsaved changes
                const draftDataFlow = hasDraft ? await getCurrentDataFlow() : null;
                
                const executionResults = this.truncateExecutionResults(
                    this.$store.getters.getExecutionResults,
                    5
                );

                const combinedFileContent = this.attachedFiles.length > 0 ?
                    this.attachedFiles.map((f) => `=== ${f.fileName} ===\n${typeof f.fileContent === "object" ? JSON.stringify(f.fileContent, null, 2) : f.fileContent}`).join("\n\n") :
                    null;
                const fileNames = this.attachedFiles.length > 0 ?
                    this.attachedFiles.map((f) => f.fileName).join(", ") :
                    null;

                // Clear the attached files from UI
                this.clearAllAttachedFiles();

                // Handle streaming events
                const handleStreamEvent = (event) => {
                    // Helper to ensure message is added to chat on first event
                    const ensureMessageAdded = () => {
                        if (streamingMessageIndex === null) {
                            this.$store.commit('addAgentChatMessage', streamingMessage);
                            streamingMessageIndex = this.chatMessages.length - 1;
                        }
                    };

                    // Use shared tool icon and label mappings
                    const toolIcons = TOOL_ICONS;
                    const toolNames = TOOL_LABELS;

                    if (event.type === 'token') {
                        // Add streaming message to chat if not already added
                        ensureMessageAdded();
                        
                        // Skip if this is marked as the final token (will be handled by complete event)
                        if (event.isFinal === true) {
                            return;
                        }

                        // Mark previous token step as complete (no longer active)
                        const lastTokenIndex = streamingMessage.thinkingSteps.map(s => s.type).lastIndexOf('token');
                        if (lastTokenIndex !== -1) {
                            streamingMessage.thinkingSteps[lastTokenIndex].status = 'complete';
                        }

                        // Add new token step to thinking steps
                        streamingMessage.thinkingSteps.push({
                            type: 'token',
                            timestamp: new Date(),
                            content: event.content,
                            status: 'active',
                            icon: 'mdi-text'
                        });
                        
                        // Trigger reactivity with a NEW object AND new array
                        this.$store.commit('updateAgentChatMessage', {
                            index: streamingMessageIndex,
                            message: { 
                                ...streamingMessage,
                                thinkingSteps: [...streamingMessage.thinkingSteps]
                            }
                        });

                        this.$nextTick(() => {
                            this.$refs.chatMessages.scrollToBottom();
                        });

                    } else if (event.type === 'tool_start') {
                        const toolLabel = toolNames[event.tool] || `Using ${event.tool}`;
                        const toolIcon = toolIcons[event.tool] || 'mdi-cog';
                        
                        // Add streaming message if not already added
                        ensureMessageAdded();

                        // Find the last tool step (ignoring any token steps that may have come after)
                        let lastToolStep = null;
                        for (let i = streamingMessage.thinkingSteps.length - 1; i >= 0; i--) {
                            if (streamingMessage.thinkingSteps[i].type === 'tool') {
                                lastToolStep = streamingMessage.thinkingSteps[i];
                                break;
                            }
                        }

                        // Only add a new tool step if the last tool is different or not active
                        const shouldAddNewTool = !lastToolStep || 
                                                 lastToolStep.tool !== event.tool

                        if (shouldAddNewTool) {
                            streamingMessage.thinkingSteps.push({
                                type: 'tool',
                                timestamp: new Date(),
                                tool: event.tool,
                                label: toolLabel,
                                args: event.args,
                                status: 'active',
                                icon: toolIcon
                            });

                            // Trigger reactivity with a NEW object AND new array
                            this.$store.commit('updateAgentChatMessage', {
                                index: streamingMessageIndex,
                                message: { 
                                    ...streamingMessage,
                                    thinkingSteps: [...streamingMessage.thinkingSteps]
                                }
                            });

                            this.$nextTick(() => {
                                this.$refs.chatMessages.scrollToBottom();
                            });
                        }

                    } else if (event.type === 'tool_end') {
                        // Mark the last ACTIVE tool step as complete
                        if (streamingMessageIndex !== null) {
                            // Find the last ACTIVE tool step and mark it complete
                            // This ensures we complete tools in the order they finish
                            for (let i = streamingMessage.thinkingSteps.length - 1; i >= 0; i--) {
                                if (streamingMessage.thinkingSteps[i].type === 'tool' &&
                                    streamingMessage.thinkingSteps[i].status === 'active') {
                                    streamingMessage.thinkingSteps[i].status = 'complete';
                                    break;
                                }
                            }

                            // Trigger reactivity with a NEW object AND new array
                            this.$store.commit('updateAgentChatMessage', {
                                index: streamingMessageIndex,
                                message: {
                                    ...streamingMessage,
                                    thinkingSteps: [...streamingMessage.thinkingSteps]
                                }
                            });
                        }

                    } else if (event.type === 'complete') {
                        // Update with final response data
                        if (streamingMessageIndex !== null) {
                            streamingMessage.content = event.data.message || event.data.explanation || '';
                            streamingMessage.timestamp = event.data.timestamp || new Date();
                            streamingMessage.isStreaming = false;
                            // Keep thinking steps for history, mark all as complete
                            streamingMessage.thinkingSteps.forEach(step => {
                                if (step.status === 'active') {
                                    step.status = 'complete';
                                }
                            });
                            streamingMessage.thinkingStepsExpanded = false; // Collapsed by default
                            
                            // Add fields that are used for change suggestions
                            if (event.data.changes) {
                                streamingMessage.changes = event.data.changes;
                                streamingMessage.breakdownSteps = event.data.breakdownSteps || [];
                                streamingMessage.edges = event.data.edges || [];
                                streamingMessage.groupStatuses = {};
                                streamingMessage.allChangesProcessed = false;
                                streamingMessage.isProcessingBulk = false;
                            }
                            
                            // Add suggested questions if present
                            if (event.data.suggestedQuestions) {
                                streamingMessage.suggestedQuestions = event.data.suggestedQuestions;
                            }

                            // Trigger reactivity with a NEW object
                            this.$store.commit('updateAgentChatMessage', {
                                index: streamingMessageIndex,
                                message: { ...streamingMessage }
                            });
                        }

                    } else if (event.type === 'error') {
                        // Handle streaming error - clear incomplete message
                        if (streamingMessageIndex !== null) {
                            // Remove the incomplete streaming message
                            this.$store.commit('removeAgentChatMessage', streamingMessageIndex);
                        }
                        
                        // Add error message
                        this.$store.commit('addAgentChatMessage', {
                            type: "assistant",
                            content: "An error occurred while processing your request. Please try again.",
                            timestamp: new Date()
                        });
                    }
                };
                // Always use agent for all chat interactions with streaming
                const response = await klcService.sendAgentMessage(
                    this.agentThreadId,
                    userMessage,
                    this.$store.state.projectName,
                    this.$store.state.projectVersion,
                    this.dataFlow.name || null,
                    draftDataFlow,
                    executionResults,
                    combinedFileContent,
                    fileNames,
                    this.$store.state.projectType,
                    handleStreamEvent
                );

                if (!response.success) {
                    // Remove incomplete streaming message if it exists
                    if (streamingMessageIndex !== null) {
                        this.$store.commit('removeAgentChatMessage', streamingMessageIndex);
                    }

                    this.$store.commit('addAgentChatMessage', {
                        type: "assistant",
                        content: "An error occurred while processing your request. Please try again.",
                        timestamp: new Date()
                    });
                }
            } catch (error) {
                // Remove incomplete streaming message if it exists
                if (streamingMessageIndex !== null) {
                    this.$store.commit('removeAgentChatMessage', streamingMessageIndex);
                }

                this.$store.commit('addAgentChatMessage', {
                    type: "assistant",
                    content: "Unable to connect to the service. Please check your connection and try again.",
                    timestamp: new Date()
                });
            } finally {
                this.$store.commit('setChatLoading', false);
                this.stopThinkingAnimation();
                this.$nextTick(() => {
                    this.$refs.chatMessages.scrollToBottom();
                });
            }
        },
        removeAttachedFile(index) {
            this.attachedFiles.splice(index, 1);
        },
        clearAllAttachedFiles() {
            this.attachedFiles = [];
        },
        truncateExecutionResults(executionResults, maxRows = 5) {
            if (!executionResults || Object.keys(executionResults).length === 0) {
                return null;
            }

            const truncated = JSON.parse(JSON.stringify(executionResults));
            Object.keys(truncated).forEach((nodeId) => {
                const nodeResult = truncated[nodeId];

                if (nodeResult && Array.isArray(nodeResult.data)) {
                    const originalLength = nodeResult.data.length;

                    if (originalLength > maxRows) {
                        nodeResult.data = nodeResult.data.slice(0, maxRows);
                        nodeResult.truncated = true;
                        nodeResult.originalRowCount = originalLength;
                        nodeResult.displayedRowCount = maxRows;
                    }
                }
            });

            return truncated;
        },
        startThinkingAnimation() {
            this.thinkingDots = 1;
            this.thinkingInterval = setInterval(() => {
                this.thinkingDots = (this.thinkingDots % 3) + 1;
            }, 500);
        },
        stopThinkingAnimation() {
            if (this.thinkingInterval) {
                clearInterval(this.thinkingInterval);
                this.thinkingInterval = null;
                this.thinkingDots = 1;
            }
        },
        selectSuggestedPrompt(promptText) {
            this.userInput = promptText;
            this.sendMessage();
        },
        handleAcceptChange({
            messageIndex,
            changeIndex,
            isGrouped
        }) {
            if (isGrouped) {
                this.acceptGroupedChange(messageIndex, changeIndex);
            } else {
                this.acceptIndividualChange(messageIndex, changeIndex);
            }
        },
        handleDeclineChange({
            messageIndex,
            changeIndex,
            isGrouped
        }) {
            if (isGrouped) {
                this.declineGroupedChange(messageIndex, changeIndex);
            } else {
                this.declineIndividualChange(messageIndex, changeIndex);
            }
        },
        async acceptIndividualChange(messageIndex, groupedChangeIndex) {
            const message = this.chatMessages[messageIndex];
            const groupedChanges = this.getGroupedChanges(message.changes, message.groupStatuses || {}, message.edges || []);
            const change = groupedChanges[groupedChangeIndex];

            if (change.isGrouped) {
                await this.acceptGroupedChange(messageIndex, groupedChangeIndex);
                return;
            }

            change.isProcessing = true;

            try {
                const nodeEdges = (message.edges || []).filter(
                    (edge) => edge.sourceNodeId === change.nodeId || edge.targetNodeId === change.nodeId
                );
                const success = await applyAIChangesToFlow([change], nodeEdges);

                if (success) {
                    change.status = "accepted";
                    // Update the original change object in message.changes
                    const originalChange = message.changes.find(
                        c => c.nodeId === change.nodeId && 
                        c.property === change.property && 
                        c.changeType === change.changeType
                    );
                    if (originalChange) {
                        originalChange.status = "accepted";
                    }
                    this.checkAllChangesProcessed(messageIndex);
                } else {
                    this.showError = true;
                    this.errorMessage = "Failed to apply change to the flow";
                }
            } catch (error) {
                this.showError = true;
                this.errorMessage = "An error occurred while applying change";
                console.error("Error applying individual change:", error);
            } finally {
                change.isProcessing = false;
                this.$nextTick(() => {
                    this.$refs.chatMessages.scrollToBottom();
                });
            }
        },
        declineIndividualChange(messageIndex, groupedChangeIndex) {
            const message = this.chatMessages[messageIndex];
            const groupedChanges = this.getGroupedChanges(message.changes, message.groupStatuses || {}, message.edges || []);
            const change = groupedChanges[groupedChangeIndex];

            if (change.isGrouped) {
                this.declineGroupedChange(messageIndex, groupedChangeIndex);
                return;
            }

            change.status = "declined";
            // Update the original change object in message.changes
            const originalChange = message.changes.find(
                c => c.nodeId === change.nodeId && 
                c.property === change.property && 
                c.changeType === change.changeType
            );
            if (originalChange) {
                originalChange.status = "declined";
            }
            this.checkAllChangesProcessed(messageIndex);
        },
        async acceptGroupedChange(messageIndex, groupIndex) {
            const message = this.chatMessages[messageIndex];
            const groupedChanges = this.getGroupedChanges(message.changes, message.groupStatuses || {}, message.edges || []);
            const group = groupedChanges[groupIndex];

            group.isProcessing = true;

            try {
                const groupEdges = (message.edges || []).filter(
                    (edge) => edge.sourceNodeId === group.nodeId || edge.targetNodeId === group.nodeId
                );
                const success = await applyAIChangesToFlow(group.allChanges, groupEdges);

                if (success) {
                    group.allChanges.forEach((change) => {
                        change.status = "accepted";
                    });

                    if (!message.groupStatuses) {
                        message.groupStatuses = {};
                    }
                    message.groupStatuses[group.nodeId] = "accepted";

                    this.checkAllChangesProcessed(messageIndex);
                } else {
                    this.showError = true;
                    this.errorMessage = `Failed to apply changes to ${group.nodeName}`;
                }
            } catch (error) {
                this.showError = true;
                this.errorMessage = "An error occurred while applying grouped changes";
                console.error("Error applying grouped change:", error);
            } finally {
                group.isProcessing = false;
                this.$nextTick(() => {
                    this.$refs.chatMessages.scrollToBottom();
                });
            }
        },
        declineGroupedChange(messageIndex, groupIndex) {
            const message = this.chatMessages[messageIndex];
            const groupedChanges = this.getGroupedChanges(message.changes, message.groupStatuses || {}, message.edges || []);
            const group = groupedChanges[groupIndex];

            group.allChanges.forEach((change) => {
                change.status = "declined";
            });

            if (!message.groupStatuses) {
                message.groupStatuses = {};
            }
            message.groupStatuses[group.nodeId] = "declined";

            this.checkAllChangesProcessed(messageIndex);
        },
        async acceptAllChanges(messageIndex) {
            const message = this.chatMessages[messageIndex];
            message.isProcessingBulk = true;

            const allUnprocessedChanges = message.changes.filter((c) => !c.status);

            try {
                const success = await applyAIChangesToFlow(allUnprocessedChanges, message.edges || []);

                if (success) {
                    allUnprocessedChanges.forEach((change) => {
                        change.status = "accepted";
                    });
                    this.checkAllChangesProcessed(messageIndex);
                } else {
                    this.showError = true;
                    this.errorMessage = "Failed to apply changes to the flow";
                }
            } catch (error) {
                this.showError = true;
                this.errorMessage = "An error occurred while applying changes";
                console.error("Error applying bulk changes:", error);
            } finally {
                message.isProcessingBulk = false;
            }
        },
        declineAllChanges(messageIndex) {
            const message = this.chatMessages[messageIndex];
            message.changes.forEach((change) => {
                if (!change.status) {
                    change.status = "declined";
                }
            });
            this.checkAllChangesProcessed(messageIndex);
        },
        checkAllChangesProcessed(messageIndex) {
            const message = this.chatMessages[messageIndex];

            const visibleChanges = this.getUserVisibleChanges(message.changes);
            const visibleProcessed = visibleChanges.every((change) => change.status);

            if (visibleProcessed) {
                message.changes.forEach((change) => {
                    if (!change.status && isAutoHandledProperty(change.property)) {
                        const relatedChange = message.changes.find(
                            (c) => c.nodeId === change.nodeId && c.status && !isAutoHandledProperty(c.property)
                        );
                        change.status = relatedChange ? relatedChange.status : "accepted";
                    }
                });
            }

            const allProcessed = message.changes.every((change) => change.status);

            if (allProcessed && !message.allChangesProcessed) {
                message.allChangesProcessed = true;

                this.$nextTick(() => {
                    this.$refs.chatMessages.scrollToBottom();
                });
            }
        },
        getUserVisibleChanges(changes) {
            if (!changes) return [];
            return changes.filter((c) => !isAutoHandledProperty(c.property));
        },
        getGroupedChanges(changes, groupStatuses = {}, edges = []) {
            if (!changes) return [];

            const grouped = [];
            const nodeCreationGroups = new Map();
            const nodeAdditionGroups = new Map();

            // First pass: identify and group node creation changes
            for (const change of changes) {
                if (isNodeCreation(change)) {
                    if (!nodeCreationGroups.has(change.nodeId)) {
                        nodeCreationGroups.set(change.nodeId, {
                            isGrouped: true,
                            isCreation: true,
                            nodeId: change.nodeId,
                            nodeName: change.nodeName,
                            nodeType: change.nodeType,
                            changeType: "create",
                            position: change.position,
                            properties: [],
                            allChanges: [],
                            edges: [],
                            status: groupStatuses[change.nodeId] || null,
                            isProcessing: false,
                            stepNumber: change.stepNumber,
                        });
                    }

                    nodeCreationGroups.get(change.nodeId).allChanges.push(change);

                    if (!isAutoHandledProperty(change.property)) {
                        nodeCreationGroups.get(change.nodeId).properties.push({
                            property: change.property,
                            newValue: change.newValue,
                            reasoning: change.reasoning,
                        });
                    }
                }
            }

            // Second pass: identify and group 'add' changes
            const addChangesByNode = new Map();
            for (const change of changes) {
                if (
                    change.changeType === "add" &&
                    !isNodeCreation(change) &&
                    !isAutoHandledProperty(change.property)
                ) {
                    if (!addChangesByNode.has(change.nodeId)) {
                        addChangesByNode.set(change.nodeId, []);
                    }
                    addChangesByNode.get(change.nodeId).push(change);
                }
            }

            // Group multiple 'add' changes to the same node
            for (const [nodeId, addChanges] of addChangesByNode.entries()) {
                if (addChanges.length > 1) {
                    const firstChange = addChanges[0];
                    nodeAdditionGroups.set(nodeId, {
                        isGrouped: true,
                        isAddition: true,
                        nodeId: firstChange.nodeId,
                        nodeName: firstChange.nodeName,
                        nodeType: firstChange.nodeType,
                        changeType: "add",
                        properties: addChanges.map((c) => ({
                            property: c.property,
                            newValue: c.newValue,
                            reasoning: c.reasoning,
                        })),
                        allChanges: addChanges,
                        edges: [],
                        status: groupStatuses[nodeId] || null,
                        isProcessing: false,
                        stepNumber: firstChange.stepNumber,
                    });
                }
            }

            // Associate edges with their target nodes
            if (edges && edges.length > 0) {
                edges.forEach(edge => {
                    if (nodeCreationGroups.has(edge.targetNodeId)) {
                        nodeCreationGroups.get(edge.targetNodeId).edges.push(edge);
                    }
                    if (nodeAdditionGroups.has(edge.targetNodeId)) {
                        nodeAdditionGroups.get(edge.targetNodeId).edges.push(edge);
                    }
                });
            }

            // Add grouped node creations
            for (const group of nodeCreationGroups.values()) {
                if (group.properties.length > 0) {
                    grouped.push(group);
                }
            }

            // Add grouped node additions
            for (const group of nodeAdditionGroups.values()) {
                grouped.push(group);
            }

            // Add all other changes (non-grouped)
            const groupedNodeIds = new Set([
                ...Array.from(nodeCreationGroups.keys()),
                ...Array.from(nodeAdditionGroups.keys()),
            ]);

            // Add deletion groups
            const nodeDeletionGroups = new Map();
            for (const change of changes) {
                if (isNodeDeletion(change)) {
                    if (!nodeDeletionGroups.has(change.nodeId)) {
                        nodeDeletionGroups.set(change.nodeId, {
                            isGrouped: true,
                            isDeletion: true,
                            nodeId: change.nodeId,
                            nodeName: change.nodeName,
                            nodeType: change.nodeType,
                            changeType: change.changeType,
                            reasoning: change.reasoning,
                            allChanges: [],
                            edges: [],
                            status: groupStatuses[change.nodeId] || null,
                            isProcessing: false,
                            stepNumber: change.stepNumber,
                        });
                        groupedNodeIds.add(change.nodeId);
                    }
                    nodeDeletionGroups.get(change.nodeId).allChanges.push(change);
                }
            }

            for (const group of nodeDeletionGroups.values()) {
                grouped.push(group);
            }

            for (const change of changes) {
                const isAlreadyGrouped =
                    (isNodeCreation(change) && groupedNodeIds.has(change.nodeId)) ||
                    (isNodeDeletion(change) && groupedNodeIds.has(change.nodeId)) ||
                    (change.changeType === "add" &&
                        groupedNodeIds.has(change.nodeId) &&
                        addChangesByNode.get(change.nodeId)?.length > 1);

                if (isAlreadyGrouped || isAutoHandledProperty(change.property)) {
                    continue;
                }

                grouped.push({
                    ...change,
                    isGrouped: false,
                    properties: [{
                        property: change.property,
                        currentValue: change.currentValue,
                        newValue: change.newValue,
                        reasoning: change.reasoning,
                    }],
                });
            }

            return grouped.sort((a, b) => (a.stepNumber || 0) - (b.stepNumber || 0));
        },
        getFileType(fileName) {
            const ext = fileName.split('.').pop().toLowerCase();
            const typeMap = {
                'pdf': 'document',
                'doc': 'document',
                'docx': 'document',
                'txt': 'text',
                'csv': 'table',
                'xls': 'table',
                'xlsx': 'table',
                'xlsm': 'table',
                'json': 'code',
                'xml': 'code',
                'yaml': 'code',
                'yml': 'code',
                'jpg': 'image',
                'jpeg': 'image',
                'png': 'image',
                'gif': 'image'
            };
            return typeMap[ext] || 'file';
        },
        clearChatSession() {
            this.$store.commit('clearAgentChat');
            this.userInput = "";
            this.attachedFiles = [];
            
            // Clear agent thread
            this.$store.commit('setAgentThreadId', null);
        },
        generateStaticPrompts() {
            const dataFlowName = this.dataFlow?.name;
            const projectName = this.project?.name;

            const prompts = [];

            if (dataFlowName) {
                // Data flow level prompts
                prompts.push({
                    text: "Which flow am I working in?"
                });
                prompts.push({
                    text: "What does my flow do?"
                });
                prompts.push({
                    text: "What are the data inputs for my flow?"
                });

            } else if (projectName) {
                // Project level prompts
                prompts.push({
                    text: "Which project am I working in?"
                });
                prompts.push({
                    text: "What does my project do?"
                });
                prompts.push({
                    text: "Which flows are in my project?"
                });
            }

            return prompts;
        }
    }
};
</script>

<style lang="scss" scoped>
.chatbot-content {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
}
</style>
