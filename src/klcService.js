import axios from '@/plugins/axios';
import store from '@/store';

class klcService {

    /**
     * Fetches the environment parameters from the backend.
     *
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async fetchEnvParameters() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/parameters');
            if (res.status === 200) {
                store.commit('setEnvParameters', res.data);
                return { success: true, data: res.data };
            } else {
                console.error('Failed to fetch Environment Parameters');
                return { success: false, data: null };
            }
        } catch (err) {
            console.error('Error making call to backend app server.', err);
            return { success: false, data: null };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches the project list from the backend.
     *
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async getProjectList() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/projects');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server.');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Creates a new project with the given details.
     *
     * @param {string} projectType - The type of project.
     * @param {string} projectName - The name of the project.
     * @param {string} projectDescription - The description of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async createProject(projectType, projectName, projectDescription, projectVersion) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/projects', {
                projectType,
                projectName,
                projectDescription,
                projectVersion
            });
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Deletes a project with the given name and version.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async deleteProject(projectName, projectVersion, projectType) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/projects/${projectName}/${projectVersion}/${projectType}`);
            return { success: res.status === 204, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches a single project with the given name and version.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async getProject(projectName, projectVersion) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            if (err.response?.status === 404) {
                return { success: false, error: 'Project not found' };
            }
            return { success: false, error: 'Internal server error' };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Updates a project with the given name, version, and data.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {Object} projectData - The project data to save.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async saveProject(projectName, projectVersion, projectData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(`/api/projects/${projectName}/${projectVersion}`, {
                projectData
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            if (err.response?.status === 404) {
                return { success: false, error: 'Project not found' };
            }
            return { success: false, error: 'Internal server error' };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches the list of data flows for a given project.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async getDataFlowList(projectName, projectVersion) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/dataflows`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Creates a new data flow with the given details for a specified project.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async createDataFlow(projectName, projectVersion, dataFlowName, dataFlowDescription) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows`, {
                dataFlowName,
                dataFlowDescription
            });
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return { success: false, error: err.response?.data?.error || 'Error creating data flow' };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Uploads a data flow file to the backend.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {string} fileType - The type of the file (e.g., CSV, JSON).
     * @param {File} fileData - The file to be uploaded.
     * @returns {Promise<Object>} - A promise that resolves to an object containing the status of the operation and the response data from the backend. Returns an empty object in case of error.
     */
    static async importDataFlowFile(projectName, projectVersion, dataFlowName, dataFlowDescription, fileType, fileData, dataFlowEnvVars = {}, excelSheetName = '') {
        try {
            store.commit('setLoading', true);

            const formData = new FormData();
            formData.append('dataFlowName', dataFlowName);
            formData.append('dataFlowDescription', dataFlowDescription);
            formData.append('fileType', fileType);
            formData.append('file', fileData);
            formData.append('dataFlowEnvVars', JSON.stringify(dataFlowEnvVars));
            formData.append('excelSheetName', excelSheetName);

            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/import`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });
            return { success: res.status === 201, data: res.data };

        } catch (err) {
            console.error('Error making call to backend app server', err);
            const errorMessage = err.response?.data?.error || 'Failed to import data flow file';
            return { success: false, error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Imports a data flow file with progress tracking via Server-Sent Events
     * 
     * @param {string} projectName - The name of the project
     * @param {string} projectVersion - The version of the project
     * @param {string} dataFlowName - The name of the data flow
     * @param {string} dataFlowDescription - Description of the data flow
     * @param {string} fileType - Type of file (json, yml, alteryx, etc.)
     * @param {File} fileData - The file data to import
     * @param {Object} dataFlowEnvVars - Environment variables for the data flow
     * @param {Function} onProgress - Callback function(step, progress, data) called with progress updates
     * @param {string} excelSheetName - Optional Excel sheet name
     * @returns {Promise<Object>} - The response data from the backend
     */
    static async importDataFlowFileWithProgress(projectName, projectVersion, dataFlowName, dataFlowDescription, fileType, fileData, dataFlowEnvVars = {}, onProgress = null, excelSheetName = '') {
        let eventSource = null;
        let completedFlowData = null;
        
        return new Promise(async (resolve, reject) => {
            try {
                store.commit('setLoading', true);

                // Step 1: Create a progress session
                if (onProgress) onProgress('Creating import session...', 0, {});
                
                const sessionRes = await axios.post('/api/dataflows/import/session');
                if (sessionRes.status !== 201) {
                    throw new Error('Failed to create import session');
                }
                
                const sessionId = sessionRes.data.sessionId;

                // Step 2: Set up SSE listener for progress updates
                if (onProgress) {
                    eventSource = new EventSource(`/api/dataflows/import/progress/${sessionId}`);
                    
                    eventSource.onmessage = (event) => {
                        try {
                            const data = JSON.parse(event.data);
                            
                            if (data.type === 'progress') {
                                onProgress(data.message || data.step, data.progress, data);
                            } else if (data.type === 'complete') {
                                // Capture the flow data when import completes
                                completedFlowData = data.flowData;
                                onProgress('Import complete!', 100, data);
                                
                                // Close SSE connection
                                if (eventSource) {
                                    eventSource.close();
                                }
                                
                                // Resolve with the completed flow data
                                store.commit('setLoading', false);
                                resolve({ success: true, data: completedFlowData, sessionId });
                            } else if (data.type === 'error') {
                                console.error('Import error:', data.message);
                                if (onProgress) onProgress('Error: ' + data.message, 100, data);
                                
                                // Close SSE connection
                                if (eventSource) {
                                    eventSource.close();
                                }
                                
                                store.commit('setLoading', false);
                                reject(new Error(data.message || 'Import failed'));
                            }
                        } catch (err) {
                            console.error('Error parsing SSE message:', err);
                        }
                    };
                    
                    eventSource.onerror = (error) => {
                        console.error('SSE connection error:', error);
                        if (eventSource) {
                            eventSource.close();
                        }
                        store.commit('setLoading', false);
                        reject(new Error('SSE connection failed'));
                    };
                }

                // Step 3: Start the import with sessionId
                const formData = new FormData();
                formData.append('dataFlowName', dataFlowName);
                formData.append('dataFlowDescription', dataFlowDescription);
                formData.append('fileType', fileType);
                formData.append('file', fileData);
                formData.append('dataFlowEnvVars', JSON.stringify(dataFlowEnvVars));
                formData.append('sessionId', sessionId);
                if (excelSheetName) {
                    formData.append('excelSheetName', excelSheetName);
                }

                await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/import`, formData, {
                    headers: {
                        'Content-Type': 'multipart/form-data'
                    }
                });

                // If no progress tracking, resolve immediately
                if (!onProgress) {
                    store.commit('setLoading', false);
                    resolve({ success: true, sessionId });
                }

            } catch (err) {
                console.error('Error importing data flow with progress:', err);
                const errorMessage = err.response?.data?.error || 'Failed to import data flow file';
                if (onProgress) onProgress('Error: ' + errorMessage, 100, { error: errorMessage });
                
                if (eventSource) {
                    eventSource.close();
                }
                
                store.commit('setLoading', false);
                reject(err);
            }
        });
    }

    /**
     * Fetches the data flow details for a specified project and data flow name.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async getDataFlow(projectName, projectVersion, dataFlowName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Updates the data flow details for a specified project.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {Object} flowData - The data flow details.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async saveDataFlow(projectName, projectVersion, flowData) {
        try {
            store.commit('setLoading', true);
            const dataFlowName = flowData.name;
            const res = await axios.put(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}`, {
                flowData
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            if (err.response && err.response.status === 405) {
                // Conflict detected - return conflict information for user resolution
                return {
                    success: false,
                    conflict: true,
                    conflictInfo: err.response.data.conflictInfo,
                    updateNotAllowed: err.response.data.updateNotAllowed,
                    reason: err.response.data.reason,
                    message: err.response.data.error
                };
            }
            return { success: false, error: err.response?.data?.error || 'Unknown error' };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Checks whether an API endpoint suffix is available (not used by another flow).
     *
     * @param {string} endpointSuffix - The endpoint suffix to check.
     * @param {string} excludeProject - The current project name (to exclude from the check).
     * @param {string} excludeFlow - The current flow name (to exclude from the check).
     * @returns {Promise<Object>} - { available: boolean, usedBy: { projectName, flowName } | null }
     */
    static async checkEndpointAvailability(endpointSuffix, excludeProject, excludeFlow) {
        try {
            const res = await axios.get(`/api/invoke/check-endpoint/${endpointSuffix}`, {
                params: { excludeProject, excludeFlow }
            });
            return res.data;
        } catch (err) {
            console.error('Error checking endpoint availability', err);
            return { available: false };
        }
    }

    /**
     * Deletes the data flow for a specified project and data flow name.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async deleteDataFlow(projectName, projectVersion, dataFlowName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}`);
            return { success: res.status === 204, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Downloads data flow information for a specific project version.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string|string[]} dataFlowName - The specific data flow name
     * @returns {Promise<void>} - A promise that resolves when the download is initiated.
     */
    static async downloadDataFlow(projectName, projectVersion, dataFlowName, dataFlow) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/download`, {
                dataFlowName,
                dataFlow
            });

            const zipFileName = res.data.fileName;
            this.downloadFile(zipFileName);
        } catch (err) {
            console.error('Error making call to backend app server', err);
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Uploads file data to the backend.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} nodeId - The ID of the node.
     * @param {File} file - The file to be uploaded.
     * @returns {Promise<Object>} - The response data from the backend, or an empty object in case of error.
     */
    static async uploadFileData(projectName, projectVersion, dataFlowName, nodeId, file) {
        try {
            store.commit('setLoading', true);

            const formData = new FormData();
            formData.append('file', file);

            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeId}/files`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Saves the output node file to the backend and triggers a file download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} nodeId - The ID of the node.
     * @param {Object} node - The node containing the data to be saved.
     * @returns {Promise<void>} - A promise that resolves when the file download is initiated.
     */
    static async saveOutputNodeFile(projectName, projectVersion, dataFlowName, node) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${node.id}/outputFile`, {
                node
            });

            const fileName = res.data.fileName;
            this.downloadFile(fileName);
        } catch (err) {
            console.error('Error making call to backend app server', err);
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Starts execution of a data flow and returns a job reference.
     *
     * @param {string} projectType - The type of project
     * @param {string} projectName - The name of the project
     * @param {string} projectVersion - The version of the project
     * @param {string} dataFlowName - The name of the data flow
     * @param {Object} draftDataFlow - The data flow configuration
     * @returns {Promise<Object>} - Object containing success status, job reference, and engine type
     */
    static async startDataFlowExecution(projectType, projectName, projectVersion, dataFlowName, draftDataFlow) {
        try {
            store.commit('setExecuting', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/execute/start`, {
                projectType,
                draftDataFlow
            });
            return { success: res.status === 200, jobReference: res.data.jobReference, execEngine: res.data.execEngine, jobStatus: res.data.jobStatus, nodes: res.data.nodes };
        } catch (err) {
            console.error('Error starting data flow execution:', err);
            store.commit('setExecuting', false);
            return { success: false, error: err.response?.data?.error || 'Error starting execution' };
        }
    }

    /**
     * Checks the status of a running data flow execution.
     *
     * @param {string} projectName - The name of the project
     * @param {string} projectVersion - The version of the project
     * @param {string} dataFlowName - The name of the data flow
     * @param {string} jobReference - The reference ID for the job
     * @returns {Promise<Object>} - Object containing success status and execution status details
     */
    static async checkDataFlowStatus(projectName, projectVersion, dataFlowName, jobReference) {
        try {
            store.commit('setExecuting', true);
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/execute/status`, {
                params: { jobReference }
            });
            return { success: res.status === 200, status: res.data.status, executedNodes: res.data.executedNodes };
        } catch (err) {
            console.error('Error checking data flow status:', err);
            store.commit('setExecuting', false);
            return { success: false, error: err.response?.data?.error || 'Error fetching results' };
        }
    }

    /**
     * Retrieves the results of a completed data flow execution.
     *
     * @param {string} projectName - The name of the project
     * @param {string} projectVersion - The version of the project
     * @param {string} dataFlowName - The name of the data flow
     * @param {string} jobReference - The reference ID for the job
     * @param {string} [node] - Optional node for single node result
     * @returns {Promise<Object>} - Object containing success status and execution results
     */
    static async getDataFlowResults(projectName, projectVersion, dataFlowName, jobReference, node = null) {
        try {
            store.commit('setExecuting', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/execute/results`, {
                jobReference,
                node
            });
            return { 
                success: res.status === 200, 
                results: res.data
            };
        } catch (err) {
            console.error('Error getting data flow results:', err);
            return { success: false, error: err.response?.data?.error || 'Error fetching results' };
        }
    }

    /**
     * Cleans up a data flow execution job reference.
     *
     * @param {string} projectName - The name of the project
     * @param {string} projectVersion - The version of the project
     * @param {string} dataFlowName - The name of the data flow
     * @param {string} jobReference - The reference ID for the job
     * @returns {Promise<Object>} - Object containing success status
     */
    static async cleanupDataFlowExecution(projectName, projectVersion, dataFlowName, jobReference) {
        try {
            store.commit('setExecuting', true);
            const res = await axios.delete(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/execute/cleanup`, {
                params: { jobReference }
            });
            return { success: res.status === 200 };
        } catch (err) {
            console.error('Error cleaning up data flow execution:', err);
            store.commit('setExecuting', false);
            return { success: false, error: err.response?.data?.error || 'Error cleaning up execution' };
        } finally {
            store.commit('setExecuting', false);
        }
    }

    /**
     * Executes a node with provided node and input data.
     *
     * @param {string} projectType - The type of project.
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} nodeId - The ID of the node.
     * @param {Object} nodeData - The data for the node.
     * @param {Object} inputData - The input data.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async executeNode(projectType, projectName, projectVersion, dataFlowName, nodeData, inputData, dataFlowEnvVars = {}, dataFlowSettings = {}, executionResults = {}) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeData.id}/execute`, {
                projectType,
                nodeData,
                inputData,
                dataFlowEnvVars,
                dataFlowSettings,
                executionResults
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return { success: false, error: err.response.data.error };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Starts a new agent conversation and returns a thread ID
     *
     * @param {string} projectName - The name of the project
     * @param {string} projectVersion - The version of the project
     * @returns {Promise<Object>} - Object containing success status and threadId
     */
    static async startAgentConversation(projectName, projectVersion) {
        try {
            const response = await axios.get('/api/agent/conversation/start', {
                params: {
                    projectName,
                    projectVersion
                }
            });

            return {
                success: true,
                threadId: response.data.threadId,
                timestamp: response.data.timestamp
            };
        } catch (err) {
            console.error('Error starting agent conversation:', err);
            return {
                success: false,
                error: err.response?.data?.error || 'Failed to start conversation'
            };
        }
    }

    /**
     * Sends a message to the agent in an existing conversation thread with streaming support
     *
     * @param {string} threadId - The conversation thread ID
     * @param {string} message - The user's message
     * @param {string} dataFlowName - Optional data flow name for context
     * @param {Object} draftDataFlow - Optional current data flow state for context
     * @param {Object} executionResults - Optional execution results for context
     * @param {string} fileContent - Optional file content to include
     * @param {string} uploadedFileName - Optional file name
     * @param {Function} onEvent - Callback function to handle streaming events
     * @returns {Promise<Object>} - Object containing success status and final response
     */
    static async sendAgentMessage(threadId, message, projectName, projectVersion, dataFlowName = null, draftDataFlow = null, executionResults = null, fileContent = null, uploadedFileName = null, projectType = null, onEvent = null) {
        try {
            const payload = {
                message,
                projectName,
                projectVersion,
                ...(dataFlowName && { dataFlowName }),
                ...(draftDataFlow && { draftDataFlow }),
                ...(executionResults && { executionResults }),
                ...(fileContent && { fileContent }),
                ...(uploadedFileName && { uploadedFileName }),
                ...(projectType && { projectType })
            };

            const response = await fetch(
                `/api/agent/conversation/${threadId}/chat`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'csrf-token': store.state.csrfToken,
                        'role': store.state.auth.role
                    },
                    credentials: 'same-origin',
                    body: JSON.stringify(payload)
                }
            );

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                return {
                    success: false,
                    error: errorData.error || 'Request failed'
                };
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let finalResponse = null;

            while (true) {
                const { done, value } = await reader.read();
                
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                
                // Process complete SSE messages
                const lines = buffer.split('\n');
                buffer = lines.pop(); // Keep incomplete line in buffer

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const eventData = JSON.parse(line.slice(6));
                            
                            // Call event handler if provided
                            if (onEvent) {
                                onEvent(eventData);
                            }

                            // Store final complete response
                            if (eventData.type === 'complete') {
                                finalResponse = eventData.data;
                            }
                        } catch (parseError) {
                            console.error('Error parsing SSE event:', parseError);
                        }
                    }
                }
            }

            return {
                success: true,
                data: finalResponse
            };

        } catch (error) {
            console.error('Error sending agent message:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Uploads a file for chat context to be used with the AI ChatBot.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {File} file - The file to be uploaded.
     * @returns {Promise<Object>} - The response object containing the success status, file content and name.
     */
    static async uploadChatFile(projectName, projectVersion, dataFlowName, file) {
        try {
            store.commit('setLoading', true);

            const formData = new FormData();
            formData.append('file', file);

            const response = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName || 'na'}/chat/upload`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });

            return {
                success: !!(response && response.data?.success),
                data: {
                    fileName: response.data.fileName,
                    fileContent: response.data.fileContent
                }
            };

        } catch (err) {
            console.error('Error uploading chat file:', err);
            return {
                success: false,
                error: err.response?.data?.error || 'Failed to upload file for chat context.'
            };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Generates project-level documentation asynchronously.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} projectType - The type of the project (e.g., 'etl', 'rules').
     * @returns {Promise<Object>} - The response object containing job ID.
     */
    static async generateProjectDocumentation(projectName, projectVersion, projectType) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/${projectType}/documentation/generate`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error starting documentation generation:', err);
            return {
                success: false,
                error: err.response?.data?.error || err.message || 'Failed to start documentation generation'
            };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Checks the status of a documentation generation job.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} jobId - The job ID to check.
     * @returns {Promise<Object>} - The response object containing job status.
     */
    static async checkDocumentationJobStatus(projectName, projectVersion, jobId) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/documentation/status/${jobId}`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error checking documentation job status:', err);
            return {
                success: false,
                error: err.message
            };
        }
    }

    /**
     * Retrieves saved project documentation.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response object containing documentation.
     */
    static async getProjectDocumentation(projectName, projectVersion) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/documentation`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error retrieving project documentation:', err);
            return {
                success: false,
                error: err.message,
                hasDocumentation: false
            };
        }
    }

    /**
     * Downloads project documentation PDF.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     */
    static async downloadProjectDocumentation(projectName, projectVersion) {
        try {
            const response = await axios.get(
                `/api/projects/${projectName}/${projectVersion}/documentation/download`,
                { responseType: 'blob' }
            );
            
            // Create a download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${projectName}_${projectVersion}_Documentation.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Error downloading project documentation:', err);
            throw err;
        }
    }

    /**
     * Generates user stories asynchronously.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response object containing job ID.
     */
    static async generateUserStories(projectName, projectVersion) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/user-stories/generate`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error starting user stories generation:', err);
            return {
                success: false,
                error: err.response?.data?.error || err.message || 'Failed to start user stories generation'
            };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Checks the status of a user stories generation job.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} jobId - The job ID to check.
     * @returns {Promise<Object>} - The response object containing job status.
     */
    static async checkUserStoriesJobStatus(projectName, projectVersion, jobId) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/user-stories/status/${jobId}`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error checking user stories job status:', err);
            return {
                success: false,
                error: err.message
            };
        }
    }

    /**
     * Retrieves saved user stories.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response object containing user stories.
     */
    static async getUserStories(projectName, projectVersion) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/user-stories`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error retrieving user stories:', err);
            return {
                success: false,
                error: err.message,
                hasUserStories: false
            };
        }
    }

    /**
     * Updates a user story field.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow containing the story.
     * @param {string} storyId - The ID of the story to update.
     * @param {string} field - The field to update ('storyDetails' or 'acceptanceCriteria' or 'testCases').
     * @param {string} value - The new value for the field.
     * @returns {Promise<Object>} - The response object.
     */
    static async updateUserStory(projectName, projectVersion, dataFlowName, storyId, field, value) {
        try {
            const res = await axios.put(
                `/api/projects/${projectName}/${projectVersion}/user-stories/${encodeURIComponent(dataFlowName)}/${storyId}`,
                { field, value }
            );
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error updating user story:', err);
            return {
                success: false,
                error: err.response?.data?.error || err.message || 'Failed to update user story'
            };
        }
    }

    /**
     * Downloads user stories PDF.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     */
    static async downloadUserStories(projectName, projectVersion) {
        try {
            const response = await axios.get(
                `/api/projects/${projectName}/${projectVersion}/user-stories/download`,
                { responseType: 'blob' }
            );
            
            // Create a download link
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${projectName}_${projectVersion}_Requirements.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Error downloading user stories:', err);
            throw err;
        }
    }

    /**
     * Generates lineage asynchronously.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response object containing job ID.
     */
    static async generateLineage(projectName, projectVersion) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/lineage/generate`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error starting lineage generation:', err);
            return {
                success: false,
                error: err.response?.data?.error || err.message || 'Failed to start lineage generation'
            };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Checks the status of a lineage generation job.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} jobId - The job ID to check.
     * @returns {Promise<Object>} - The response object containing job status.
     */
    static async checkLineageJobStatus(projectName, projectVersion, jobId) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/lineage/status/${jobId}`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error checking lineage job status:', err);
            return {
                success: false,
                error: err.message
            };
        }
    }

    /**
     * Retrieves saved lineage data.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @returns {Promise<Object>} - The response object containing lineage data.
     */
    static async getLineageData(projectName, projectVersion) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/lineage`);
            
            return {
                success: true,
                data: res.data
            };
        } catch (err) {
            console.error('Error retrieving lineage data:', err);
            return {
                success: false,
                error: err.message,
                hasLineage: false
            };
        }
    }
    
    /**
     * Downloads a lineage diagram as SVG.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} flowName - The name of the data flow.
     * @param {string} svgContent - The SVG content to download.
     */
    static async downloadLineageSVG(projectName, projectVersion, flowName, svgContent) {
        try {
            // Create a blob from the SVG content
            const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${projectName}_${projectVersion}_${flowName}_Lineage.svg`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Error downloading lineage SVG:', err);
            throw err;
        }
    }

    /**
     * Downloads all lineage diagrams as a ZIP file.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {Array} lineageData - Array of lineage objects with flowName and svgContent.
     */
    static async downloadAllLineageSVGs(projectName, projectVersion, lineageData) {
        try {
            // Download each SVG individually with a small delay to prevent browser blocking
            for (let i = 0; i < lineageData.length; i++) {
                const { flowName, svgContent } = lineageData[i];
                await this.downloadLineageSVG(projectName, projectVersion, flowName, svgContent);
                // Add small delay between downloads
                if (i < lineageData.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 200));
                }
            }
        } catch (err) {
            console.error('Error downloading all lineage SVGs:', err);
            throw err;
        }
    }

    /**
     * Generates a description for a node with provided node and output data.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} nodeId - The ID of the node.
     * @param {Object} nodeData - The data for the node.
     * @param {Array} outputData - The output data.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async generateNodeDescription(projectName, projectVersion, dataFlowName, nodeId, nodeData, outputData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeId}/description`, {
                nodeData,
                outputData
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Analyzes SQL query using generative AI based on specified action
     * @param {string} action - Type of analysis to perform ('identify_issues' or 'best_practices')
     * @param {string} projectName - Name of the project
     * @param {string} projectVersion - Version of the project
     * @param {string} dataFlowName - Name of the data flow
     * @param {string} nodeId - ID of the node containing the SQL query
     * @param {Object} nodeData - Data associated with the node
     * @param {Object} inputData - Input data for the SQL query
     * @param {Object} dataFlowSettings - Settings for the data flow
     * @returns {Promise<Object>} Object containing:
     *   - success: boolean indicating if the request was successful
     *   - data: response data from the analysis
     */
    static async analyzeSQLQuery(action, projectName, projectVersion, dataFlowName, nodeId, nodeData, inputData, dataFlowSettings) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeId}/analyze-sql`, {
                action,
                nodeData,
                inputData,
                dataFlowSettings
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Generates code for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {string} codeType - The type of code to generate (e.g., 'yaml', 'pyspark').
     * @param {Object} envVars - Object containing environment variables key-value pairs
     * @param {Array} nodes - An array of nodes to be included in the generated code.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generateCode(codeType, projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog = false, envVars = {}) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/generateCode`, {
                codeType,
                dataFlowName,
                draftDataFlow,
                includeChangeLog,
                envVars
            });

            const zipFileName = res.data.fileName;
            this.downloadFile(zipFileName);
            return { success: true };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            const errorMessage = err.response?.data?.error || 'Failed to generate code';
            return { success: false, error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Generates JSON code for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {Object} draftDataFlow - The data flow object containing flow configuration.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generateJSON(projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars) {
        return this.generateCode('json', projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars);
    }

    /**
     * Generates YAML code for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {Array} nodes - An array of nodes to be included in the generated code.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generateYAML(projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars) {
        return this.generateCode('yaml', projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars);
    }

    /**
     * Generates PySpark code for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {Array} nodes - An array of nodes to be included in the generated code.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generatePySpark(projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars) {
        return this.generateCode('pyspark', projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars);
    }

    /**
     * Generates JavaScript code for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {Array} nodes - An array of nodes to be included in the generated code.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generateJavaScript(projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars) {
        return this.generateCode('js', projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars);
    }

    /**
     * Generates JSON for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {Array} nodes - An array of nodes to be included in the generated code.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generatePySparkServiceJSON(projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars) {
        return this.generateCode('nodesjson', projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog, envVars);
    }

    /**
     * Generates BPMN code for a given project and data flow and triggers a download.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} dataFlowDescription - The description of the data flow.
     * @param {Array} nodes - An array of nodes to be included in the generated code.
     * @returns {Promise<void>} - A promise that resolves when the code download is initiated.
     */
    static async generateBPMN(projectName, projectVersion, dataFlowName, draftDataFlow, includeChangeLog) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/generateBPMN`, {
                dataFlowName,
                draftDataFlow,
                includeChangeLog
            });

            const zipFileName = res.data.fileName;
            this.downloadFile(zipFileName);
        } catch (err) {
            console.error('Error making call to backend app server', err);
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches the list of credentials from the backend.
     *
     * @returns {Promise<Object>} - A promise that resolves to an object containing the response data from the backend,
     *                              with a success flag indicating the status of the operation. If an error occurs,
     *                              an empty object is returned.
     */
    static async getCredentialsList() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/credentials');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Creates new credentials.
     *
     * @param {string} credentialsType - The type of credentials to be created.
     * @param {string} credentialsName - The name of the credentials to be created.
     * @param {Object} credentialsData - The data object containing the credentials information.
     * @returns {Promise<Object>} - A promise that resolves to an object containing the response data from the backend,
     *                              with a success flag indicating the status of the operation. If an error occurs,
     *                              an empty object is returned.
     */
    static async createCredentials(credentialsType, credentialsName, credentialsData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/credentials', {
                credentialsType,
                credentialsName,
                credentialsData
            });
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Retrieves existing credentials.
     *
     * @param {string} credentialsType - The type of credentials to be retrieved.
     * @param {string} credentialsName - The name of the credentials to be retrieved.
     * @returns {Promise<Object>} - A promise that resolves to an object containing the response data from the backend,
     *                              with a success flag indicating the status of the operation. If an error occurs,
     *                              an empty object is returned.
     */
    static async getCredentials(credentialsType, credentialsName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/credentials/${credentialsType}/${credentialsName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Updates existing credentials.
     *
     * @param {string} credentialsType - The type of credentials to be updated.
     * @param {string} credentialsName - The name of the credentials to be updated.
     * @param {Object} credentialsData - The data object containing the updated credentials information.
     * @returns {Promise<Object>} - A promise that resolves to an object containing the response data from the backend,
     *                              with a success flag indicating the status of the operation. If an error occurs,
     *                              an empty object is returned.
     */
    static async updateCredentials(credentialsType, credentialsName, credentialsData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(`/api/credentials/${credentialsType}/${credentialsName}`, {
                credentialsData
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Saves file data to the backend and triggers a download.
     *
     * @param {string} fileName - The name of the file.
     * @param {Object} data - The data to be saved.
     * @param {string} format - The format of the saved data.
     * @returns {Promise<void>} - A promise that resolves when the file download is initiated.
     */
    static async saveFileData(fileName, data, format) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/files/zip', {
                fileName,
                data,
                format
            });

            const zipFileName = res.data.fileName;
            this.downloadFile(zipFileName);
        } catch (err) {
            console.error('Error making call to backend app server', err);
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches the existing SQLite DB list from the backend.
     *
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async getSQLiteDatabases() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/databases/sqlite');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Creates a new user with the given details.
     *
     * @param {string} username - The username of the user.
     * @param {string} email - The email of the user.
     * @param {string} credential - The auth credential of the user.
     * @param {string} role - The role of the user.
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async createUser(username, email, password, role) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/users', {
                username,
                email,
                password,
                role
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches a list of users from the backend API.
     * This function commits to the Vuex store to indicate loading before the request,
     * and handles it upon completion regardless of the outcome.
     *
     * @returns {Promise<Object>} An object indicating the success status and the data fetched, or an error message.
     */
    static async getUsers() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/users');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Updates user information in the backend database.
     * This function sends a POST request with the user data to be updated.
     * It manages loading state via Vuex and handles success or error response accordingly.
     *
     * @param {Object} body - The user data to update.
     * @returns {Promise<Object>} An object indicating the success status and the updated data, or an error message.
     */
    static async updateUser(body) {
        try {
            store.commit('setLoading', true);
            const res = await axios.patch(`/api/users/${body.username}`, body);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Deletes a user from the backend database.
     * This function sends a DELETE request with the user data to identify which user to delete.
     * It manages loading state via Vuex and provides feedback on the operation's success or failure.
     *
     * @param {Object} body - Identifying data for the user to be deleted.
     * @returns {Promise<Object>} An object indicating the success status of the operation, or an error message.
     */
    static async deleteUser(username) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/users/${username}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Authenticates a user against the backend API.
     * This method sends the login credentials via a POST request and handles the authentication response.
     * It updates the Vuex store loading state during the process and returns the authentication result.
     *
     * @param {Object} data - The login credentials.
     * @returns {Promise<Object>} An object indicating whether the login was successful, the user data, or an error message.
     */
    static async login(data) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/login', data);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Resets a user's auth credential.
     *
     * @param {string} username - The username of the user whose credential is to be reset.
     * @param {string} oldPassword - The current credential of the user to verify their identity.
     * @param {string} newPassword - The new credential the user wishes to set.
     * @param {string} confirmPassword - The new credential repeated to ensure there are no typographical errors.
     * @returns {Promise<Object>} - A promise that resolves to an object containing the response data from the backend.
     *                              This object includes a success flag indicating the status of the credential reset operation.
     *                              In case of an error, the promise resolves to an object containing an error message.
     */
    static async resetPassword(username, oldPassword, newPassword, confirmPassword) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/resetPassword', {
                username, oldPassword, newPassword, confirmPassword
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }
    /**
     * Creates a new role with specified permissions.
     *
     * @param {string} roleName - The name of the role to be created.
     * @param {boolean} viewProject - Permission to view projects.
     * @param {boolean} updateProject - Permission to update projects.
     * @param {boolean} uploadProject - Permission to upload projects.
     * @param {boolean} downloadProject - Permission to download projects.
     * @param {boolean} generateCode - Permission to generate YAML and PySpark Code
     * @returns {Promise<Object>} - The response data from the backend.
     */
    static async createRole(roleName, entitlements) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/roles', {
                roleName,
                entitlements
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches a list of all roles from the backend.
     *
     * @returns {Promise<Object>} - A promise that resolves to an object containing the response data from the backend.
     *                              On success, the data attribute contains a list of all roles.
     *                              This call does not explicitly handle errors; in case of an error, an empty object is returned.
     */
    static async getRoles() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/roles');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Updates an existing role with new permissions.
     *
     * @param {Object} body - The updated role data. This should include the role ID to be updated and the new permissions.
     * @returns {Promise<Object>} - The response data from backend
     */
    static async updateRole(roleId, body) {
        try {
            store.commit('setLoading', true);
            const res = await axios.patch(`/api/roles/${roleId}`, body);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Deletes an existing role.
     *
     * @param {String} roleId - The ID of the role to be deleted.
     * @returns {Promise<Object>} - The response data from backend
     */
    static async deleteRole(roleId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/roles/${roleId}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Retrieves details for a specific role.
     *
     * @param {String} roleId - The ID of the role for which details are to be retrieved.
     * @returns {Promise<Object>} - The response data from backend
     */
    static async getRoleDetails(roleId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/roles/${roleId}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }
    /**
     * Retrieves the entitlements for a specific user by their user ID.
     * @param {string} userId - The ID of the user to fetch entitlements for.
     * @returns {Promise<Object>} - A promise that resolves with an object indicating success or error, and containing relevant data or error message.
     */
    static async getUserEntitlements(userId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/users/${userId}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }
    /**
     * Downloads a file by opening a new window and submitting a form with the CSRF token.
     *
     * @param {string} fileName - The name of the file to be downloaded.
     * @returns {void}
     */
    static downloadFile(fileName) {
        const csrfToken = store.state.csrfToken;
        const url = `/api/files/download?fileName=${encodeURIComponent(fileName)}&csrfToken=${csrfToken}`;
        window.open(url);
    }

    /**
     * Static method to create a change log entry by making a POST request to the backend server.
     * @param {string} jiraId - The JIRA identifier for the change.
     * @param {string} comments - The comments associated with the change.
     * @param {string} projectName - The name of the project for which the change is being logged.
     * @param {string} projectVersion - The version of the project at the time of the change.
     * @param {string} dataFlowName - The name of the data flow affected by this change.
     * @param {string} user - The user who is responsible for the change.
     * @returns {Promise<Object>} - A promise that resolves with the result of the backend request, containing either success data or an error message.
     */
    static async createChangeLog(jiraId, comments, projectName, projectVersion, dataFlowName, user) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/changeLogs`, {
                jiraId, 
                comments, 
                projectName, 
                projectVersion, 
                dataFlowName, 
                user
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            const errorMessage = err.response && err.response.data && err.response.data.message ? err.response.data.message : 'Unknown error';
            console.error('Error making call to backend app server', errorMessage);
            return { error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }
    /**
     * Static method to update a data flow by making a PUT request to the backend server.
     * @param {string} projectName - The name of the project associated with the data flow.
     * @param {string} id - The identifier of the data flow to be updated.
     * @param {Object} updateData - The data used to update the data flow.
     * @returns {Promise<Object>} - A promise that resolves with the result of the backend request, containing either success data or an error message, or showing a warning dialog if the error status is 405.
     */
    static async updateDataFlow(projectName, id, updateData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(`/api/projects/${projectName}/dataflow/${id}`, {
                updateData
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return { showWarningDialog: err.status === 405 };
        } finally {
            store.commit('setLoading', false);
        }
    }
    /**
     * Static method to update a project by making a PUT request to the backend server.
     * @param {string} projectName - The name of the project to be updated.
     * @param {string} id - The identifier of the project to be updated.
     * @param {Object} updateData - The data used to update the project.
     * @returns {Promise<Object>} - A promise that resolves with the result of the backend request, containing either success data or an error message, or showing a warning dialog if the error status is 405.
    */
    static async updateProject(projectName, id, updateData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(`/api/projects/${projectName}/${id}`, {
                updateData
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return { showWarningDialog: err.status === 405 };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /** 
    * Static method to duplicate a data flow within a specified project and version by making a POST request to the backend server. 
    * @param {string} projectName - The name of the project containing the data flow to be duplicated. 
    * @param {string} projectVersion - The version of the project containing the data flow.
    * @param {string} dataFlowName - The name of the data flow to duplicate. 
    * @param {string} newDataFlowName - The name for the new, duplicated data flow. *
    * @returns {Promise} - A promise that resolves with the result of the backend request, containing either success data or an empty object if an error occurred. 
    */
    static async duplicateDataFlow(projectName, projectVersion, dataFlowName, newDataFlowName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/duplicate`, { newDataFlowName: newDataFlowName });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Static method to lock or unlock a data flow within a specified project by making a POST request to the backend server.
     * @param {string} projectName - The name of the project containing the data flow to be locked or unlocked.
     * @param {string} dataFlowName - The name of the data flow to lock or unlock.
     * @param {string} lockedBy - The username of the person attempting to lock or unlock the data flow.
     * @param {boolean} lock - Determines whether the data flow should be locked (true) or unlocked (false).
     * @returns {Promise} - A promise that resolves with the result of the backend request, containing either success data or an empty object if an error occurred.
     */
    static async lockDataFlow(projectName, dataFlowName, lockedBy, lock) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/dataflows/${dataFlowName}/lock`, { lockedByUser: lockedBy, lockDataflow: lock });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error making call to backend app server');
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get a list of custom functions of a specific type
     * @param {string} functionType - The type of functions to list (e.g., 'python', 'javascript', 'java', 'sql')
     * @param {string} projectName - The name of the project to get functions from
     * @returns {Promise} - A promise that resolves with the list of functions and their metadata
     */
    static async listCustomFunctions(functionType, projectName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/functions/${functionType}/${projectName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching custom functions:', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get the code content of a specific custom function
     * @param {string} functionType - The type of function (e.g., 'python', 'javascript', 'java', 'sql')
     * @param {string} functionName - The name of the function to retrieve
     * @param {string} projectName - The name of the project to get the function from
     * @returns {Promise} - A promise that resolves with the function code and metadata
     */
    static async getCustomFunction(functionType, functionName, projectName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/functions/${functionType}/${functionName}/${projectName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching custom function:', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Create or update a custom function
     * @param {string} functionType - The type of function (e.g., 'python', 'javascript', 'java', 'sql')
     * @param {string} functionName - The name of the function
     * @param {string} code - The function code content
     * @param {string} projectName - The name of the project to save the function in
     * @returns {Promise} - A promise that resolves with the result of the operation
     */
    static async saveCustomFunction(functionType, functionName, code, projectName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(`/api/functions/${functionType}/${functionName}/${projectName}`, { code });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error saving custom function:', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Delete a specific custom function
     * @param {string} functionType - The type of function (e.g., 'python', 'javascript', 'java', 'sql')
     * @param {string} functionName - The name of the function to delete
     * @param {string} projectName - The name of the project to delete the function from
     * @returns {Promise} - A promise that resolves with the result of the deletion
     */
    static async deleteCustomFunction(functionType, functionName, projectName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/functions/${functionType}/${functionName}/${projectName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error deleting custom function:', err);
            return {};
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get user's toolbar preferences
     * @param {string} username - The username
     * @returns {Promise} - A promise that resolves with toolbar preferences
     */
    static async getToolbarPreferences(username) {
        try {
            const res = await axios.get(`/api/users/${username}/toolbar-preferences`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching toolbar preferences:', err);
            return { success: false, error: err };
        }
    }

    /**
     * Update user's toolbar preferences
     * @param {string} username - The username
     * @param {Object} preferences - Object containing visibleButtons and buttonOrder arrays
     * @returns {Promise} - A promise that resolves with the result of the update
     */
    static async updateToolbarPreferences(username, preferences) {
        try {
            const res = await axios.put(`/api/users/${username}/toolbar-preferences`, preferences);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error updating toolbar preferences:', err);
            return { success: false, error: err };
        }
    }

    // ============================================================================
    // Persona API Methods
    // ============================================================================

    /**
     * Get agent tool groups for persona configuration
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @returns {Promise} - A promise that resolves with tool groups list
     */
    static async getToolGroups(projectName, projectVersion) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/personas/tools`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching tool groups:', err);
            return { success: false, error: err };
        }
    }

    /**
     * Create a new persona
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {Object} personaData - Persona configuration data
     * @returns {Promise} - A promise that resolves with created persona
     */
    static async createPersona(projectName, projectVersion, personaData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(
                `/api/projects/${projectName}/${projectVersion}/personas`,
                personaData
            );
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error creating persona:', err);
            return { success: false, error: err?.response?.data || err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Update an existing persona
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} personaId - The persona ID
     * @param {Object} personaData - Updated persona data
     * @returns {Promise} - A promise that resolves with updated persona
     */
    static async updatePersona(projectName, projectVersion, personaId, personaData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(
                `/api/projects/${projectName}/${projectVersion}/personas/${personaId}`,
                personaData
            );
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error updating persona:', err);
            return { success: false, error: err?.response?.data || err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get all personas for a project
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @returns {Promise} - A promise that resolves with personas list
     */
    static async getPersonas(projectName, projectVersion) {
        try {
            const res = await axios.get(`/api/projects/${projectName}/${projectVersion}/personas`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching personas:', err);
            return { success: false, error: err };
        }
    }

    /**
     * Get a specific persona by ID
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} personaId - The persona ID
     * @returns {Promise} - A promise that resolves with persona data
     */
    static async getPersonaById(projectName, projectVersion, personaId) {
        try {
            const res = await axios.get(
                `/api/projects/${projectName}/${projectVersion}/personas/${personaId}`
            );
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching persona:', err);
            return { success: false, error: err };
        }
    }

    /**
     * Delete a persona
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} personaId - The persona ID
     * @returns {Promise} - A promise that resolves with deletion result
     */
    static async deletePersona(projectName, projectVersion, personaId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(
                `/api/projects/${projectName}/${projectVersion}/personas/${personaId}`
            );
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error deleting persona:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Generate an optimized agent prompt using LLM based on context
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} generationMode - The generation mode (simple, detailed, custom)
     * @param {string} promptAction - The prompt action (new, refine)
     * @param {string} existingPrompt - The existing prompt (for refine mode)
     * @param {Object} context - Context object with persona details and tool groups
     * @returns {Promise<Object>} - Object with success status and generated prompt
     */
    static async generatePersonaPrompt(projectName, projectVersion, generationMode, promptAction, existingPrompt, context) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/personas/generate-prompt`, {
                generationMode,
                promptAction,
                existingPrompt,
                context
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('[klcService] Error generating persona prompt:', err);
            const errorMessage = err.response?.data?.error || 'Failed to generate prompt';
            return { success: false, error: errorMessage };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get available LLM models for personas
     * @returns {Promise<Object>} - Object with success status and model list
     */
    static async getAvailableModels() {
        try {
            const res = await axios.get('/api/models/available');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('[klcService] Error fetching available models:', err);
            return { success: false, error: err };
        }
    }

    // ============================================================================
    // Data Stores API Methods
    // ============================================================================

    /**
     * Get all data stores for a project
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @returns {Promise} - A promise that resolves with data stores list
     */
    static async getDataStores(projectName, projectVersion) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/data-stores/${projectName}/${projectVersion}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error getting data stores:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get a specific data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @returns {Promise} - A promise that resolves with data store details
     */
    static async getDataStore(projectName, projectVersion, storeName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/data-stores/${projectName}/${projectVersion}/${storeName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error getting data store:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Create a new data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @param {string} description - Optional description
     * @returns {Promise} - A promise that resolves with creation result
     */
    static async createDataStore(projectName, projectVersion, storeName, description = '', customAttributesSchema = []) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/data-stores/${projectName}/${projectVersion}`, {
                storeName,
                description,
                customAttributesSchema
            });
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error creating data store:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Delete a data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @returns {Promise} - A promise that resolves with deletion result
     */
    static async deleteDataStore(projectName, projectVersion, storeName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/data-stores/${projectName}/${projectVersion}/${storeName}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error deleting data store:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Update custom attributes schema for a data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @param {Array} customAttributesSchema - Array of custom attribute definitions
     * @returns {Promise} - A promise that resolves with update result
     */
    static async updateDataStoreAttributes(projectName, projectVersion, storeName, customAttributesSchema, onEvent = null) {
        try {
            store.commit('setLoading', true);
            
            // If no callback provided, use regular PUT request
            if (!onEvent) {
                const res = await axios.put(`/api/data-stores/${projectName}/${projectVersion}/${storeName}/attributes`, {
                    customAttributesSchema
                });
                return { success: res.status === 200, data: res.data };
            }
            
            // Use SSE for streaming progress
            // Get auth details from store (matching axios interceptor)
            const csrfToken = store.state.csrfToken;
            const roleId = store.state.auth?.role;
            const userId = store.state.auth?._id;
            
            // Build headers object to match axios interceptor
            const headers = {
                'Content-Type': 'application/json',
                'csrf-token': csrfToken
            };
            
            // Only add role and user-id if they're defined
            if (roleId) {
                headers['role'] = roleId;
            }
            if (userId) {
                headers['user-id'] = userId;
            }
            
            const response = await fetch(`/api/data-stores/${projectName}/${projectVersion}/${storeName}/attributes`, {
                method: 'PUT',
                headers: headers,
                body: JSON.stringify({ customAttributesSchema }),
                credentials: 'same-origin'
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                
                if (done) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (onEvent) {
                                onEvent(data);
                            }
                        } catch (e) {
                            console.error('Error parsing SSE data:', e);
                        }
                    }
                }
            }

            return { success: true };
        } catch (err) {
            console.error('Error updating data store attributes:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get all files in a data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @returns {Promise} - A promise that resolves with files list
     */
    static async getDataStoreFiles(projectName, projectVersion, storeName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/data-stores/${projectName}/${projectVersion}/${storeName}/files`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error getting data store files:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Upload a file to a data store with SSE progress updates
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @param {File} file - The file to upload
     * @param {Function} onProgress - Callback for progress updates (progress, status, message)
     * @returns {Promise} - A promise that resolves with upload result
     */
    static async uploadFileToDataStoreWithProgress(projectName, projectVersion, storeName, file, onProgress) {
        return new Promise((resolve, reject) => {
            const formData = new FormData();
            formData.append('file', file);

            // Get auth details from store (matching axios interceptor)
            const csrfToken = store.state.csrfToken;
            const roleId = store.state.auth?.role;
            const userId = store.state.auth?._id;
                                    
            // Build headers object to match axios interceptor
            // IMPORTANT: Don't set Content-Type for FormData - browser sets it automatically with boundary
            const headers = {
                'csrf-token': csrfToken
            };
            
            // Only add role and user-id if they're defined
            if (roleId) {
                headers['role'] = roleId;
            }
            if (userId) {
                headers['user-id'] = userId;
            }
            
            fetch(`/api/data-stores/${projectName}/${projectVersion}/${storeName}/upload-stream`, {
                method: 'POST',
                body: formData,
                headers: headers,
                credentials: 'same-origin',
            }).then(response => {
                const contentType = response.headers.get('content-type') || '';
                
                // If response is not OK or not an SSE stream, handle as error
                if (!response.ok) {
                    if (contentType.includes('application/json')) {
                        return response.json().then(errorData => {
                            console.error('Upload SSE error response:', errorData);
                            throw new Error(errorData.error || errorData.message || `HTTP error! status: ${response.status}`);
                        });
                    } else {
                        return response.text().then(text => {
                            console.error('Upload SSE error response:', text);
                            throw new Error(`HTTP error! status: ${response.status} - ${text}`);
                        });
                    }
                }
                
                // Verify it's actually an SSE stream
                if (!contentType.includes('text/event-stream')) {
                    throw new Error('Expected SSE stream but got: ' + contentType);
                }
                
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = '';

                const processText = ({ done, value }) => {
                    if (done) {
                        return;
                    }

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop(); // Keep incomplete line in buffer

                    for (const line of lines) {
                        // Skip empty lines and comments
                        if (!line || line.startsWith(':')) {
                            continue;
                        }
                        
                        if (line.startsWith('data: ')) {
                            try {
                                const data = JSON.parse(line.substring(6));
                                
                                if (onProgress) {
                                    onProgress(data.progress, data.status, data.message);
                                }

                                if (data.status === 'complete') {
                                    resolve({ success: true, data: data.data });
                                } else if (data.status === 'error') {
                                    reject(new Error(data.message || 'Upload failed'));
                                }
                            } catch (e) {
                                console.error('Error parsing SSE data:', e, 'Line:', line);
                            }
                        }
                    }

                    return reader.read().then(processText);
                };

                return reader.read().then(processText);
            }).catch(error => {
                console.error('Error uploading file with progress:', error);
                reject(error);
            });
        });
    }

    /**
     * Upload multiple files to a data store with batch parallel processing and progress tracking
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @param {Array<File>} files - Array of files to upload
     * @param {Function} onProgress - Callback function for progress updates (progress, status, message, currentFile, fileStatuses)
     * @returns {Promise} - A promise that resolves with upload results
     */
    static async uploadFilesToDataStoreBatch(projectName, projectVersion, storeName, files, onProgress) {
        return new Promise((resolve, reject) => {
            const formData = new FormData();
            
            // Append all files
            files.forEach(file => {
                formData.append('files', file);
            });

            // Get auth details from store
            const csrfToken = store.state.csrfToken;
            const roleId = store.state.auth?.role;
            const userId = store.state.auth?._id;
                                    
            const headers = {
                'csrf-token': csrfToken
            };
            
            if (roleId) headers['role'] = roleId;
            if (userId) headers['user-id'] = userId;
            
            fetch(`/api/data-stores/${projectName}/${projectVersion}/${storeName}/upload-batch`, {
                method: 'POST',
                body: formData,
                headers: headers,
                credentials: 'same-origin',
            }).then(response => {
                const contentType = response.headers.get('content-type') || '';
                
                if (!response.ok) {
                    if (contentType.includes('application/json')) {
                        return response.json().then(errorData => {
                            throw new Error(errorData.error || errorData.message || `HTTP error! status: ${response.status}`);
                        });
                    } else {
                        return response.text().then(text => {
                            throw new Error(`HTTP error! status: ${response.status} - ${text}`);
                        });
                    }
                }
                
                if (!contentType.includes('text/event-stream')) {
                    throw new Error('Expected SSE stream but got: ' + contentType);
                }
                
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = '';

                const processText = ({ done, value }) => {
                    if (done) {
                        return;
                    }

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop();

                    for (const line of lines) {
                        if (!line || line.startsWith(':')) {
                            continue;
                        }
                        
                        if (line.startsWith('data: ')) {
                            try {
                                const data = JSON.parse(line.substring(6));
                                
                                if (onProgress) {
                                    onProgress(data.progress, data.status, data.message, data.currentFile, data.fileStatuses);
                                }

                                if (data.status === 'complete') {
                                    resolve({ success: true, data: data.data });
                                } else if (data.status === 'error') {
                                    reject(new Error(data.message || 'Upload failed'));
                                }
                            } catch (e) {
                                console.error('Error parsing SSE data:', e, 'Line:', line);
                            }
                        }
                    }

                    return reader.read().then(processText);
                };

                return reader.read().then(processText);
            }).catch(error => {
                console.error('Error uploading files with progress:', error);
                reject(error);
            });
        });
    }

    /**
     * Delete a file from a data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @param {string} fileName - The file name
     * @returns {Promise} - A promise that resolves with deletion result
     */
    static async deleteDataStoreFile(projectName, projectVersion, storeName, fileName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(
                `/api/data-stores/${projectName}/${projectVersion}/${storeName}/files/${fileName}`
            );
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error deleting file from data store:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Get all data stores across all projects
     * @returns {Promise} - A promise that resolves with all data stores
     */
    static async getAllDataStores() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/data-stores/all');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error getting all data stores:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Import data stores to target projects
     * @param {Array} imports - Array of import operations
     * Structure: [{
     *   storeName: string,
     *   targetProjects: [{projectName, projectVersion}]
     * }]
     * @returns {Promise} - A promise that resolves with import results
     */
    static async importDataStores(imports) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/data-stores/import', { imports });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error importing data stores:', err);
            return { 
                success: false, 
                error: err.response?.data?.error || 'Failed to import data stores' 
            };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Remove project access from a data store
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @returns {Promise} - A promise that resolves with removal result
     */
    static async removeDataStoreAccess(projectName, projectVersion, storeName) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(
                `/api/data-stores/${projectName}/${projectVersion}/${storeName}?removeAccess=true`
            );
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error removing data store access:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Update data store description
     * @param {string} projectName - The project name
     * @param {string} projectVersion - The project version
     * @param {string} storeName - The data store name
     * @param {string} description - New description
     * @returns {Promise} - A promise that resolves with update result
     */
    static async updateDataStoreDescription(projectName, projectVersion, storeName, description) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(
                `/api/data-stores/${projectName}/${projectVersion}/${storeName}/description`,
                { description }
            );
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error updating data store description:', err);
            return { 
                success: false, 
                error: err.response?.data?.error || 'Failed to update data store description' 
            };
        } finally {
            store.commit('setLoading', false);
        }
    }

    // ============================================================================
    // Dashboards API Methods
    // ============================================================================

    /**
     * Fetches all dashboards
     * @returns {Promise} - A promise that resolves with dashboards list
     */
    static async getDashboardsList() {
        try {
            store.commit('setLoading', true);
            const res = await axios.get('/api/dashboards');
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching dashboards:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Fetches a specific dashboard by ID
     * @param {string} dashboardId - The dashboard ID
     * @returns {Promise} - A promise that resolves with dashboard data
     */
    static async getDashboard(dashboardId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.get(`/api/dashboards/${dashboardId}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error fetching dashboard:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Creates a new dashboard
     * @param {Object} dashboardData - The dashboard configuration
     * @returns {Promise} - A promise that resolves with created dashboard
     */
    static async createDashboard(dashboardData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post('/api/dashboards', dashboardData);
            return { success: res.status === 201, data: res.data };
        } catch (err) {
            console.error('Error creating dashboard:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Updates an existing dashboard
     * @param {string} dashboardId - The dashboard ID
     * @param {Object} dashboardData - The updated dashboard configuration
     * @returns {Promise} - A promise that resolves with updated dashboard
     */
    static async updateDashboard(dashboardId, dashboardData) {
        try {
            store.commit('setLoading', true);
            const res = await axios.put(`/api/dashboards/${dashboardId}`, dashboardData);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error updating dashboard:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Deletes a dashboard
     * @param {string} dashboardId - The dashboard ID
     * @returns {Promise} - A promise that resolves with deletion result
     */
    static async deleteDashboard(dashboardId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.delete(`/api/dashboards/${dashboardId}`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error deleting dashboard:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Executes a dashboard query and retrieves results
     * @param {string} dashboardId - The dashboard ID
     * @returns {Promise} - A promise that resolves with query results
     */
    static async executeDashboard(dashboardId) {
        try {
            store.commit('setLoading', true);
            const res = await axios.post(`/api/dashboards/${dashboardId}/execute`);
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error executing dashboard:', err);
            return { success: false, error: err };
        } finally {
            store.commit('setLoading', false);
        }
    }

    /**
     * Downloads a file from S3 through the server proxy
     * @param {string} s3Path - The S3 path (e.g., s3://bucket-name/path/to/file.ext)
     * @param {string} credentialsName - Optional credentials name to use for S3 access
     * @returns {Promise<Object>} - Object containing success status and download URL
     */
    /**
     * Retrieves file headers from an input-file node without full execution.
     * Reads the file source (local/S3/ADLS) and returns column header names.
     *
     * @param {string} projectName - The name of the project.
     * @param {string} projectVersion - The version of the project.
     * @param {string} dataFlowName - The name of the data flow.
     * @param {string} nodeId - The ID of the input-file node.
     * @param {Object} nodeProps - The node properties containing file source configuration.
     * @returns {Promise<Object>} - Object with success status and headers array.
     */
    static async getNodeFileHeaders(projectName, projectVersion, dataFlowName, nodeId, nodeProps) {
        try {
            const res = await axios.post(`/api/projects/${projectName}/${projectVersion}/dataflows/${dataFlowName}/nodes/${nodeId}/headers`, {
                nodeProps
            });
            return { success: res.status === 200, data: res.data };
        } catch (err) {
            console.error('Error retrieving file headers:', err);
            return { success: false, error: err.response?.data?.error || 'Failed to retrieve file headers' };
        }
    }

    static async downloadS3File(s3Path, credentialsName = null) {
        try {
            const res = await axios.post('/api/files/s3-download', {
                s3Path,
                ...(credentialsName && { credentialsName })
            });
            return { success: true, ...res.data };
        } catch (err) {
            console.error('Error downloading S3 file:', err);
            return { 
                success: false, 
                error: err.response?.data?.error || 'Failed to download file from S3' 
            };
        }
    }
  
}

export default klcService;