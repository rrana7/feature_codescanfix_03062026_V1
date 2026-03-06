// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Create new Express router
const router = express.Router();

// Import MongoDB interface for Projects
const mip = require('../interfaces/MongoDB_Interface_Projects.js');

// Import interface to handle files
const lifh = require('../interfaces/Local_Interface_FileHandler.js');

// Import cloud platform file handler (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const { listObjects, getObject } = require('../interfaces/CloudPlatform_Interface_FileHandler.js');

// Import cloud platform file store interface (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const fileStore = require('../interfaces/CloudPlatform_Interface_FileStore.js');

// Import interface to handle files
const mic = require('../interfaces/MongoDB_Interface_ChangeLogs.js');

// Import MongoDB interface for Documentation
const mid = require('../interfaces/MongoDB_Interface_Documentation.js');

// Import Vector DB sync utilities
const vectorDBSync = require('../agent/utils/vectordb-sync.js');
const kbDocSync = require('../utilities/knowledgeBaseDocumentationSync.js');

// Import progress tracker for SSE updates
const progressTracker = require('../utilities/progressTracker.js');

// Define the relative path for the uploaded files
const uploadDirectory = path.join(__dirname, '../uploads');
const upload = multer({ dest: uploadDirectory });

// Define the relative path for downloadable files
const downloadsDirectory = path.join(__dirname, '../downloads');

// Define the relative path for temp files
const tempDirectory = path.join(__dirname, '../temp');

//Normalize nodes
const { normalizeNodes } = require('../utilities/normalizeNodes.js');

// Ensure key directories exist
lifh.ensureDirectoryExistsSync(uploadDirectory);
lifh.ensureDirectoryExistsSync(downloadsDirectory);
lifh.ensureDirectoryExistsSync(tempDirectory);

/**
 * Process file import with progress tracking
 * This function handles the async import with real-time progress updates via SSE
 */
async function processFileImportWithProgress(sessionId, params) {
    const { projectName, projectVersion, dataFlowName, dataFlowDescription, fileType, dataFlowEnvVars, filePath } = params;
    
    // Add small delay to ensure SSE connection is fully established
    await new Promise(resolve => setTimeout(resolve, 300));
    
    try {
        progressTracker.sendProgress(sessionId, 'Reading file...', 5);
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Read and process file based on type
        let fileData;
        
        switch (fileType) {
            case 'pyspark': {
                progressTracker.sendProgress(sessionId, 'Reading PySpark file...', 10);
                await new Promise(resolve => setTimeout(resolve, 200));
                const fileContents = await lifh.readFileData(filePath, 'utf8');
                
                progressTracker.sendProgress(sessionId, 'Detecting file format...', 20);
                await new Promise(resolve => setTimeout(resolve, 200));
                const FabricNotebookConverter = require('../utilities/fabricNotebookConverter');
                const fabricConverter = new FabricNotebookConverter();
                const detection = await fabricConverter.detectFabricNotebook(fileContents);
                
                let convertedCode = fileContents;
                
                if (detection.isFabricNotebook) {
                    progressTracker.sendProgress(sessionId, 'Converting Fabric notebook...', 30);
                    await new Promise(resolve => setTimeout(resolve, 200));
                    const conversionResult = await fabricConverter.convertToVisualFlow(fileContents, {
                        targetStorage: 's3',
                        preserveComments: true,
                        includeSparkInit: false
                    }, sessionId);
                    
                    if (!conversionResult.success) {
                        throw new Error(`Fabric notebook conversion failed: ${conversionResult.error}`);
                    }
                    
                    convertedCode = conversionResult.convertedCode;
                }
                
                progressTracker.sendProgress(sessionId, 'Parsing PySpark code...', 50);
                await new Promise(resolve => setTimeout(resolve, 200));
                const p2j = require('../utilities/pysparkToJson.js');
                fileData = await p2j.pyspark2json(convertedCode, sessionId);
                break;
            }
            case 'alteryx':
            case 'yxmd': {
                progressTracker.sendProgress(sessionId, 'Reading Alteryx file...', 10);
                await new Promise(resolve => setTimeout(resolve, 200));
                const fileContents = await lifh.readFileData(filePath, 'utf8');
                
                progressTracker.sendProgress(sessionId, 'Parsing Alteryx workflow...', 20);
                await new Promise(resolve => setTimeout(resolve, 200));
                const a2j = require('../utilities/alteryxToJson.js');
                fileData = await a2j.alteryx2json(fileContents, dataFlowEnvVars, sessionId);
                break;
            }
            default: {
                throw new Error(`Progress tracking not supported for file type: ${fileType}`);
            }
        }
        
        progressTracker.sendProgress(sessionId, 'Validating flow...', 90);
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Validate for duplicate node names
        const nodes = fileData.flow.nodes || [];
        const nodeNames = nodes.map(node => node.data.props?.alias || node.data.props?.name).filter(Boolean);
        const duplicateNames = nodeNames.filter((name, index) => nodeNames.indexOf(name) !== index);
        
        if (duplicateNames.length > 0) {
            const uniqueDuplicates = [...new Set(duplicateNames)];
            throw new Error(`Data flow contains duplicate node names: ${uniqueDuplicates.join(', ')}. Each node must have a unique name.`);
        }

        // Remove cachePDF properties for output-report nodes
        nodes.forEach(node => {
            if (node.type === 'output-report' && node.data.props) {
                delete node.data.props.cachedPDF;
            }
        });

        // Compile flow data
        const flowData = {
            name: dataFlowName,
            description: dataFlowDescription,
            data: {
                id: fileData.id,
                flow: JSON.stringify(fileData.flow),
                envVars: dataFlowEnvVars
            }
        };
        
        // Clean up the uploaded files
        lifh.cleanUpDirectory(uploadDirectory);
        
        progressTracker.sendProgress(sessionId, 'Import complete!', 100);
        progressTracker.sendComplete(sessionId, { flowData });
        
    } catch (error) {
        console.error('Error in processFileImportWithProgress:', error);
        progressTracker.sendError(sessionId, error.message);
        
        // Clean up on error
        try {
            lifh.cleanUpDirectory(uploadDirectory);
        } catch (cleanupError) {
            console.error('Cleanup error:', cleanupError);
        }
    }
}

/**
 * SSE endpoint for import progress updates
 * Streams real-time progress updates to the frontend during file imports
 */
router.get('/dataflows/import/progress/:sessionId', (req, res) => {
    const { sessionId } = req.params;

    // Validate session - if not found, wait briefly and check again
    if (!progressTracker.hasSession(sessionId)) {
        // Wait 200ms and try again (session might be being created)
        setTimeout(() => {
            if (!progressTracker.hasSession(sessionId)) {
                res.status(404).json({ error: 'Progress session not found' });
                return;
            }
            
            // Session now exists, set up SSE
            setupSSEConnection(sessionId, req, res);
        }, 200);
        return;
    }

    setupSSEConnection(sessionId, req, res);
});

/**
 * Helper function to set up SSE connection
 */
function setupSSEConnection(sessionId, req, res) {
    console.log('Setting up SSE connection for session:', sessionId);
    
    // Set up Server-Sent Events headers
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
    });

    // Send initial connection message immediately
    try {
        const connectedMsg = `data: ${JSON.stringify({ type: 'connected', sessionId })}\n\n`;
        res.write(connectedMsg);
    } catch (err) {
        // Client disconnected before connection established
        return;
    }

    // Listen for progress events
    const onProgress = (data) => {
        try {
            if (!res.writableEnded) {
                res.write(`data: ${JSON.stringify({ type: 'progress', ...data })}\n\n`);
            }
        } catch (err) {
            // Client disconnected, clean up silently
        }
    };

    const onError = (data) => {
        try {
            if (!res.writableEnded) {
                res.write(`data: ${JSON.stringify({ type: 'error', ...data })}\n\n`);
                setTimeout(() => res.end(), 100);
            }
        } catch (err) {
            // Client disconnected, clean up silently
        }
    };

    const onComplete = (data) => {
        try {
            if (!res.writableEnded) {
                res.write(`data: ${JSON.stringify({ type: 'complete', ...data })}\n\n`);
                setTimeout(() => res.end(), 100);
            }
        } catch (err) {
            // Client disconnected, clean up silently
        }
    };

    // Attach listeners
    progressTracker.on(`progress:${sessionId}`, onProgress);
    progressTracker.on(`error:${sessionId}`, onError);
    progressTracker.on(`complete:${sessionId}`, onComplete);

    // Clean up on client disconnect
    req.on('close', () => {
        progressTracker.removeListener(`progress:${sessionId}`, onProgress);
        progressTracker.removeListener(`error:${sessionId}`, onError);
        progressTracker.removeListener(`complete:${sessionId}`, onComplete);
    });
    
    // Keep-alive ping every 15 seconds
    const keepAliveInterval = setInterval(() => {
        if (res.writableEnded) {
            clearInterval(keepAliveInterval);
            return;
        }
        try {
            res.write(`: keepalive\n\n`);
        } catch (err) {
            // Client disconnected
            clearInterval(keepAliveInterval);
        }
    }, 15000);
    
    req.on('close', () => {
        clearInterval(keepAliveInterval);
    });
}

/**
 * Create a new progress tracking session
 * Returns a session ID that can be used to track import progress via SSE
 */
router.post('/dataflows/import/session', (req, res) => {
    try {
        const sessionId = progressTracker.createSession();
        res.status(201).json({ sessionId });
    } catch (error) {
        console.error('Error creating progress session:', error);
        res.status(500).json({ error: 'Failed to create progress session' });
    }
});

// Import utilities to execute nodes
const ens = require('../utilities/executeNodeSQL.js');
const enjs = require('../utilities/executeNodeJS.js');

// Import utilities to execute flows
const edfs = require('../utilities/executeDataFlowSQL.js');

// Import utility to generate code
const cg = require('../utilities/codeGen.js');

// Import utility to transform simplified JSON to Vue Flow JSON
const s2vf = require('../utilities/simpleToVueFlow.js');

// Import utility to transform legacy KLC files
const k2j = require('../utilities/legacyKLCToJson.js');

// Import utility to transform YAML files
const y2j = require('../utilities/yamlToJson.js');

// Import utility to transform Alteryx files
const a2j = require('../utilities/alteryxToJson.js');

// Import the Talend integration module
const talend = require('../interfaces/talend/index.js');

// Import utility with graph functions
const gf = require('../utilities/graphFunctions.js');

// Import utility to parse files
const fp = require('../utilities/fileParser.js');

// Import middleware to validate role permissions
const { checkRoleAccess } = require("./../middlewares/roleMiddleware.js");

// Whether or not to enable Generative AI functionality
const enableGenAI = process.env.AI_FEATURES_ENABLED === 'yes';

// Import utility with lang chain Gen AI functions
let lcf = {};
if (enableGenAI) {
    lcf = require('../utilities/langchainFunctions.js');
}

// Route to List Data Flows in Project
router.get('/projects/:projectName/:projectVersion/dataflows', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const flows = await mip.listDataFlows(projectName, projectVersion);
        res.json(flows);

    } catch (error) {
        console.error('Error retrieving data flows:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Create Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion } = req.params;
    const { dataFlowName, dataFlowDescription } = req.body;
    const userId = req.headers['user-id'] || req.headers['x-user-id'] || 'system';

    if (!projectName || !projectVersion || !dataFlowName || !dataFlowDescription) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mip.createDataFlow(projectName, projectVersion, dataFlowName, dataFlowDescription, userId);
        res.status(201).json(result);

    } catch (error) {
        console.error('Error creating data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Import Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/import', upload.single('file'), checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion } = req.params;
    const { dataFlowName, dataFlowDescription, fileType, sessionId } = req.body;
    const dataFlowEnvVars = JSON.parse(req.body.dataFlowEnvVars || '{}');
    const { file } = req;

    if (!projectName || !projectVersion || !dataFlowName || !dataFlowDescription || !fileType || !file) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    // If sessionId provided, return it immediately and process async
    if (sessionId) {
        // Validate session exists
        if (!progressTracker.hasSession(sessionId)) {
            return res.status(400).json({ error: 'Invalid session ID' });
        }
        
        // Respond immediately with session ID
        res.status(202).json({ sessionId, message: 'Import started, use SSE to track progress' });
        
        // Process file import asynchronously with progress tracking
        processFileImportWithProgress(sessionId, { projectName, projectVersion, dataFlowName, dataFlowDescription, fileType, dataFlowEnvVars, filePath: file.path })
            .catch(error => {
                console.error('Background import error:', error);
                progressTracker.sendError(sessionId, error.message);
            });
        
        return;
    }

    // Original synchronous flow (no progress tracking)
    try {
        const filePath = file.path;

        // Read contents of flow data file based on file type
        let fileData;
        switch (fileType) {
            case 'json': {
                const fileContents = await lifh.readFileData(filePath, 'json');
                fileData = s2vf.simple2vueflow(fileContents);
                break;
            }
            case 'legacy-klc': {
                const fileContents = await lifh.readFileData(filePath, 'json');
                
                // Transform legacy KLC JSON to Vue Flow JSON format
                const { flowData, inputData } = k2j.legacy2json(fileContents);

                // Save inputData if present
                if (inputData) {
                    const { nodeId, fileName, fileData } = inputData;
                    const { filePath } = await lifh.writeFileData(tempDirectory, fileName, [fileData], 'json');
                    await fileStore.createFile(projectName, projectVersion, dataFlowName, nodeId, fileName, filePath);
                }

                fileData = flowData;
                break;
            }
            case 'yml':
            case 'yaml': {
                const fileContents = await lifh.readFileData(filePath, 'utf8');
                fileData = y2j.yaml2json(fileContents, dataFlowEnvVars);
                break;
            }
            case 'talend': {
                fileData = await talend.run(filePath);
                fileData.id = fileData.flow.nodes.length;
                break;
            }
            case 'pyspark': {
                try {
                    console.log('Starting PySpark import...');
                    const fileContents = await lifh.readFileData(filePath, 'utf8');
                    console.log('File read successfully, length:', fileContents.length);
                    
                    // Auto-detect if this is a Fabric notebook
                    const FabricNotebookConverter = require('../utilities/fabricNotebookConverter');
                    const fabricConverter = new FabricNotebookConverter();
                    const detection = await fabricConverter.detectFabricNotebook(fileContents);
                    
                    console.log('Fabric detection:', detection.isFabricNotebook, 
                               'confidence:', detection.confidence, 
                               'score:', detection.score);
                    
                    let convertedCode = fileContents;
                    
                    // If it's a Fabric notebook, convert it first
                    if (detection.isFabricNotebook) {
                        console.log('Detected Fabric notebook, converting to visual flow format...');
                        
                        // Convert Fabric notebook to standard PySpark (uses Bedrock like pysparkToJson)
                        const conversionResult = await fabricConverter.convertToVisualFlow(fileContents, {
                            targetStorage: 's3',
                            preserveComments: true,
                            includeSparkInit: false
                        });
                        
                        if (!conversionResult.success) {
                            return res.status(400).json({ 
                                error: `Fabric notebook conversion failed: ${conversionResult.error}`
                            });
                        }
                        
                        console.log('Fabric notebook converted successfully');
                        convertedCode = conversionResult.convertedCode;
                    }
                    
                    // Now convert to JSON flow (works for both Fabric-converted and regular PySpark)
                    const p2j = require('../utilities/pysparkToJson.js');
                    console.log('pysparkToJson module loaded');
                    fileData = await p2j.pyspark2json(convertedCode);
                    console.log('PySpark parsing completed successfully');
                    
                } catch (pysparkError) {
                    console.error('PySpark import error:', pysparkError);
                    console.error('PySpark error stack:', pysparkError.stack);
                    return res.status(400).json({ 
                        error: 'This flow is not compatible to import as PySpark, please consider other options.'
                    });
                }
                break;
            }
            case 'alteryx':
            case 'yxmd': {
                try {
                    console.log('Starting Alteryx import...');
                    const fileContents = await lifh.readFileData(filePath, 'utf8');
                    console.log('Alteryx file read successfully, length:', fileContents.length);
                    
                    // Convert Alteryx XML to Vue Flow JSON
                    fileData = await a2j.alteryx2json(fileContents, dataFlowEnvVars);
                    console.log('Alteryx parsing completed successfully');
                    
                } catch (alteryxError) {
                    console.error('Alteryx import error:', alteryxError);
                    console.error('Alteryx error stack:', alteryxError.stack);
                    return res.status(400).json({ 
                        error: `Alteryx import failed: ${alteryxError.message}`
                    });
                }
                break;
            }
            default: {
                return res.status(400).json({ error: 'Invalid import file type' });
            }
        }

        // Clean up the uploaded files after parsing
        lifh.cleanUpDirectory(uploadDirectory);

        // Validate for duplicate node names
        const nodes = fileData.flow.nodes || [];
        const nodeNames = nodes.map(node => node.data.props?.alias || node.data.props?.name).filter(Boolean);
        const duplicateNames = nodeNames.filter((name, index) => nodeNames.indexOf(name) !== index);
        
        if (duplicateNames.length > 0) {
            const uniqueDuplicates = [...new Set(duplicateNames)];
            return res.status(400).json({ 
                error: `Data flow contains duplicate node names: ${uniqueDuplicates.join(', ')}. Each node must have a unique name.`
            });
        }

        // Remove cachePDF properties for agent nodes
        nodes.forEach(node => {
            if (node.type === 'agent' && node.data.props) {
                delete node.data.props.cachedPDF;
            }
        });

        // Compile flow data
        const flowData = {
            name: dataFlowName,
            description: dataFlowDescription,
            data: {
                id: fileData.id,
                flow: JSON.stringify(fileData.flow),
                envVars: dataFlowEnvVars
            }
        };

        // Save flow data to the DB
        // await mip.updateDataFlow(projectName, projectVersion, flowData);

        // Return flow data
        res.status(201).json(flowData);

    } catch (error) {
        console.error('Error processing file:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Read Data Flow in Project
router.get('/projects/:projectName/:projectVersion/dataflows/:dataFlowName', async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;

    if (!projectName || !projectVersion || !dataFlowName) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const result = await mip.readDataFlow(projectName, projectVersion, dataFlowName);

        if (!result) {
            return res.status(404).json({ error: 'Data flow not found' });
        }

        res.json(result);

    } catch (error) {
        console.error('Error retrieving data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Update Data Flow in Project
router.put('/projects/:projectName/:projectVersion/dataflows/:dataFlowName', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { flowData } = req.body;
    const userId = req.headers['user-id'] || req.headers['x-user-id'] || 'system';

    if (!projectName || !projectVersion || !dataFlowName || !flowData) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        // Correct the flow id if required
        const nodes = JSON.parse(flowData.data.flow || '{}').nodes || []; 
        if (flowData.data) {
            flowData.data.id = gf.getHighestNodeNumber(nodes);
        }

        // Add userId to flowData for tracking
        flowData.userId = userId;
        
        const result = await mip.updateDataFlow(projectName, projectVersion, flowData);

        if (!result) {
            return res.status(404).json({ error: 'Data flow not found' });
        }

        // Return if data flow update not allowed due to conflicts or race conditions
        if(result && result.updateNotAllowed) {
            const errorResponse = {
                error: result.message || 'Data flow update not allowed',
                updateNotAllowed: true,
                reason: result.reason
            };
            
            // Include detailed conflict information if available
            if (result.conflictInfo) {
                errorResponse.conflictInfo = result.conflictInfo;
            }
            
            return res.status(405).json(errorResponse);
        }

        // Clean up file store for deleted nodes
        await fileStore.vacuumFileStore(projectName, projectVersion, dataFlowName, JSON.parse(flowData.data.flow));

        // Sync updated data flow to Vector DB (async, don't await)
        if (process.env.AI_FEATURES_ENABLED === 'yes') {
            vectorDBSync.syncDataFlowToVectorDB(projectName, projectVersion, flowData)
                .catch(err => console.error('Vector DB sync failed:', err.message));
        }

        res.json({ updatedAt: result.updatedAt });

    } catch (error) {
        console.error('Error updating data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Delete Data Flow in Project
router.delete('/projects/:projectName/:projectVersion/dataflows/:dataFlowName', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;

    if (!projectName || !projectVersion || !dataFlowName) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const result = await mip.deleteDataFlow(projectName, projectVersion, dataFlowName);

        if (!result) {
            return res.status(404).json({ error: 'Data flow not found' });
        }

        // Clean up file store for deleted data flow
        await fileStore.vacuumFileStore(projectName, projectVersion, dataFlowName);

        // Remove embeddings from Vector DB (async, don't await)
        if (process.env.AI_FEATURES_ENABLED === 'yes') {
            // Remove data flow embeddings
            vectorDBSync.removeDataFlowFromVectorDB(projectName, projectVersion, dataFlowName)
                .catch(err => console.error('Vector DB cleanup failed:', err.message));
            
            // Remove knowledge base embeddings (nodes, features, user stories for this flow)
            kbDocSync.removeFlowKnowledgeBase(projectName, projectVersion, dataFlowName)
                .catch(err => console.error('Knowledge base cleanup failed:', err.message));
        }

        res.sendStatus(204);

    } catch (error) {
        console.error('Error deleting data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Download Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/download', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion } = req.params;
    const { dataFlowName } = req.body;
    const draftDataFlow = req.body.dataFlow;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Start by cleaning up downloads folder
        lifh.cleanUpFolders(downloadsDirectory);

        // Prepare dataflow list
        let dataFlows;
        if (dataFlowName) {
            // Convert data flow name to array
            dataFlows = Array.isArray(dataFlowName) ? dataFlowName : [dataFlowName];
        } else {
            // If no data flow filter specified, read list of all data flows in project
            dataFlows = (await mip.listDataFlows(projectName, projectVersion)).map((x) => x.name);
        }

        // Loop over data flow list and create JSONs
        for (const dataFlow of dataFlows) {
            let result = {};

            // Fetch dataflow from DB in case of download all dataflows
            if(!draftDataFlow) {
                result = await mip.readDataFlow(projectName, projectVersion, dataFlow);
            }
            // Prep file data
            const jsonData = result && result.data ? result.data : draftDataFlow;
            jsonData.flow = JSON.parse(jsonData.flow || '{}');
                        
            // Prepare file name and save file 
            const fileName = `${ projectName }_${ projectVersion }_${ dataFlow }`.replace(/[^a-z0-9_-]/gi, '') + '.json';
            await lifh.writeFileData(downloadsDirectory, fileName, jsonData, 'json');


            // Create changeLog file and save
            const changeLogFileName = `${ projectName }_${ projectVersion }_${ dataFlow }_changeLog`.replace(/[^a-z0-9_-]/gi, '') + `.md`;
            const logs = await mic.readChangeLogs(projectName, { projectName, projectVersion, dataFlowName: dataFlow });
            await lifh.writeFileData(downloadsDirectory, changeLogFileName, logs, 'md');
        }

        // Zip the created JSON files
        const zipFileName = `${ projectName }_${ projectVersion }_DataFlows`.replace(/[^a-z0-9_-]/gi, '') + '.zip';
        const zipFile = await lifh.zipFileData(zipFileName, downloadsDirectory);

        return res.json({ fileName: zipFile.fileName, fileType: zipFile.fileType });

    } catch (error) {
        console.error('Error downloading data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Generate BPMN for Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/generateBPMN', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion } = req.params;
    const { dataFlowName, draftDataFlow, includeChangeLog } = req.body;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Start by cleaning up downloads folder
        lifh.cleanUpFolders(downloadsDirectory);

        // Prepare dataflow list
        let dataFlows;
        if (dataFlowName) {
            // Convert data flow name to array
            dataFlows = Array.isArray(dataFlowName) ? dataFlowName : [dataFlowName];
        } else {
            // If no data flow filter specified, read list of all data flows in project
            dataFlows = (await mip.listDataFlows(projectName, projectVersion)).map((x) => x.name);
        }

        // Loop over data flow list and create JSONs
        for (const dataFlow of dataFlows) {
            let result = {};

            // Fetch dataflow from DB in case of download all dataflows
            if (!draftDataFlow) {
                result = await mip.readDataFlow(projectName, projectVersion, dataFlow);
            } else {
                result = draftDataFlow;
            }
        
            // Prep data flow description and nodes
            const flowData = JSON.parse(result.data.flow || '{}'); 
            const nodes = gf.topologicalSort(flowData);
                        
            // Generate code from nodes
            const generatedCode = cg.generateBPMN(nodes);

            // create changeLog file and save
            if (includeChangeLog) {
                const changeLogFileName = `${ projectName }_${ projectVersion }_${ dataFlow }_changeLog`.replace(/[^a-z0-9_-]/gi, '') + `.md`;
                const logs = await mic.readChangeLogs(projectName, { projectName, projectVersion, dataFlowName: dataFlow });
                await lifh.writeFileData(downloadsDirectory, changeLogFileName, logs, 'md');
            }
        }

        // Zip the created JSON files
        const zipFileName = `${ projectName }_${ projectVersion }_GeneratedBPMN`.replace(/[^a-z0-9_-]/gi, '') + '.zip';
        const zipFile = await lifh.zipFileData(zipFileName, downloadsDirectory);

        return res.json({ fileName: zipFile.fileName, fileType: zipFile.fileType });
        
    } catch (error) {
        console.error('Error generating code:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Generate Code for Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/generateCode', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion } = req.params;
    const { codeType, dataFlowName, draftDataFlow, includeChangeLog } = req.body;

    if (!projectName || !projectVersion || !codeType) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Start by cleaning up downloads folder
        lifh.cleanUpFolders(downloadsDirectory);

        // Prepare dataflow list
        let dataFlows;
        if (dataFlowName) {
            // Convert data flow name to array
            dataFlows = Array.isArray(dataFlowName) ? dataFlowName : [dataFlowName];
        } else {
            // If no data flow filter specified, read list of all data flows in project
            dataFlows = (await mip.listDataFlows(projectName, projectVersion)).map((x) => x.name);
        }

        // Loop over data flow list and create JSONs
        for (const dataFlow of dataFlows) {
            let result = {};

            // Fetch dataflow from DB in case of download all dataflows
            if (!draftDataFlow) {
                result = await mip.readDataFlow(projectName, projectVersion, dataFlow);
            } else {
                result = draftDataFlow;
            }
        
            // Prep data flow description and nodes
            const dataFlowDescription = result.description;
            const flowData = JSON.parse(result.data.flow || '{}'); 
            const nodes = gf.topologicalSort(flowData);
            const edges = flowData.edges.map((x) => { return { source: x.source, target: x.target }; });
            const envVars = result.data.envVars;
                        
            // Generate code from nodes
            let generatedCode;
            try {
                generatedCode = await cg.generateCode(codeType, projectName, projectVersion, dataFlow, dataFlowDescription, nodes, edges, envVars);
            } catch (codeGenError) {
                // Return user-friendly error message for code generation failures
                return res.status(400).json({ 
                    error: codeGenError.message || 'Failed to generate code for this flow'
                });
            }

            // Prepare file name and save file 
            const fileType = cg.getExtension(codeType);
            const fileName = dataFlow.replace(/[^a-z0-9_-]/gi, '') + `.${ fileType }`;
            await lifh.writeFileData(downloadsDirectory, fileName, generatedCode, fileType);

            // create changeLog file and save
            if (includeChangeLog) {
                const changeLogFileName = `${ projectName }_${ projectVersion }_${ dataFlow }_changeLog`.replace(/[^a-z0-9_-]/gi, '') + `.md`;
                const logs = await mic.readChangeLogs(projectName, { projectName, projectVersion, dataFlowName: dataFlow });
                await lifh.writeFileData(downloadsDirectory, changeLogFileName, logs, 'md');
            }
            if(envVars && Object.keys(envVars).length > 0) {
                let envVarsArray = Object.entries(envVars).map(([key, value]) => ({
                    key,
                    value
                }));
                const envVarsFileName = `${ projectName }_${ projectVersion }_${ dataFlow }_envVars`.replace(/[^a-z0-9_-]/gi, '') + `.properties`;
                await lifh.writeFileData(downloadsDirectory, envVarsFileName, envVarsArray, 'properties');
            }
        }

        // Zip the created JSON files
        const zipFileName = `${ projectName }_${ projectVersion }_GeneratedOutput`.replace(/[^a-z0-9_-]/gi, '') + '.zip';
        const zipFile = await lifh.zipFileData(zipFileName, downloadsDirectory);

        return res.json({ fileName: zipFile.fileName, fileType: zipFile.fileType });
        
    } catch (error) {
        console.error('Error generating code:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Import executeNodeIO for file header retrieval
const enio = require('../utilities/executeNodeIO.js');

// Route to Get File Headers for an Input-File Node (without full execution)
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/nodes/:nodeId/headers', async (req, res) => {
    const { projectName, projectVersion, dataFlowName, nodeId } = req.params;
    const { nodeProps } = req.body;

    if (!projectName || !projectVersion || !dataFlowName || !nodeId || !nodeProps) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const headers = await enio.getInputFileHeaders(projectName, projectVersion, dataFlowName, nodeProps, nodeId);
        res.json({ headers });
    } catch (error) {
        console.error('Error retrieving file headers:', error);
        res.status(500).json({ error: error.message || 'Failed to retrieve file headers' });
    }
});

// Route to Upload Node File in Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/nodes/:nodeId/files', upload.single('file'), async (req, res) => {
    const { projectName, projectVersion, dataFlowName, nodeId } = req.params;
    const { file } = req;

    if (!projectName || !projectVersion || !dataFlowName || !nodeId || !file) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const fileName = file.originalname;
        const filePath = file.path;

        // Add file to file store
        await fileStore.createFile(projectName, projectVersion, dataFlowName, nodeId, fileName, filePath);

        // Clean up the uploaded files after parsing
        lifh.cleanUpDirectory(uploadDirectory);

        res.sendStatus(201);

    } catch (error) {
        console.error('Error processing file:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Save Node File in Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/nodes/:nodeId/outputFile', async (req, res) => {
    const { projectName, projectVersion, dataFlowName, nodeId } = req.params;
    const { node } = req.body;

    if (!projectName || !projectVersion || !dataFlowName || !nodeId || !node) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Get data flow information to determine execution engine
        const dataFlowInfo = await mip.readDataFlow(projectName, projectVersion, dataFlowName);
        const flowData = dataFlowInfo ? dataFlowInfo.data : {};
        const settings = flowData.settings || {};
        const executionEngine = settings.executionEngineType || 'alasql'; // Default to alasql if not specified
        
        // Parse and prepare flow data for normalization
        const parsedData = JSON.parse(flowData.flow || '{}');
        const lastNode = flowData.lastNode;
        const sortedNodes = lastNode ? gf.partialTopologicalSort(parsedData, lastNode) : gf.topologicalSort(parsedData);
        const edges = parsedData.edges;
        const envVars = flowData.envVars || {};
        
        // Get normalized list of nodes for lambda/glue executions
        let normalizedNodes = [];
        if (executionEngine === 'pyspark-glue' || executionEngine === 'pyspark-lambda') {
            // Import the normalize function
 
            normalizedNodes = await normalizeNodes(projectName, projectVersion, sortedNodes, edges, envVars, executionEngine);
        }
        
        // Start by cleaning up downloads folder
        lifh.cleanUpFolders(downloadsDirectory);

        // Check if partitioning is used (primary key exists) and using S3 storage
        const partitionKey = node.props.partitionKey || node.props.primaryPartitionKeys || node.props.secondaryPartitionKeys;
        
          // Use different path structure based on execution engine
            if (executionEngine === 'pyspark-glue' || executionEngine === 'pyspark-lambda') {
                // For Spark/Lambda, zip the entire folder structure
                const zipFileName = `${node.props.alias || 'spark_data'}.zip`;
                
                // Create a temporary directory for this node's files
                const tempNodeDir = path.join(tempDirectory, `${nodeId}_${Date.now()}`);
                lifh.ensureDirectoryExistsSync(tempNodeDir);
                
                // Find the normalized node to get the correct path
                const normalizedNode = normalizedNodes.find(n => n.nodeId === nodeId);
                
                // Determine the S3 path/prefix to list files from
                let s3Prefix;
                if (normalizedNode.fileTarget === 's3') {
                    // Use normalized S3 path (with env vars applied)
                    let s3Path = `${normalizedNode.filePath || ''}`.replace(/\/+$/, ''); // Remove trailing slashes
                    
                    // Add filename without extension if provided
                    if (normalizedNode.fileName) {
                        const fileNameWithoutExt = normalizedNode.fileName.split('.')[0];
                        s3Path = s3Path ? `${s3Path}/${fileNameWithoutExt}` : fileNameWithoutExt;
                    }
                    
                    s3Prefix = s3Path;
                }
                 else {
                    // Set default S3 output path for spark when no user S3 config
                    let s3Key = `${process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}`;
                    
                    // Add filename without extension if provided (use normalized node if available)
                    const nodeToUse = normalizedNode || node;
                    if (nodeToUse.fileName) {
                        const fileNameWithoutExt = nodeToUse.fileName.split('.')[0];
                        s3Key = `${s3Key}/${fileNameWithoutExt}`;
                    }
                    
                    s3Prefix = s3Key;
                }
                
                // Parse S3 URL format
                let bucketName, actualS3Prefix;
                if (s3Prefix.startsWith('s3://')) {
                    const s3Url = new URL(s3Prefix);
                    bucketName = s3Url.hostname;
                    actualS3Prefix = s3Url.pathname.substring(1); // Remove leading slash
                } else {
                    bucketName = process.env.S3_FILESTORE_BUCKET_NAME;
                    actualS3Prefix = s3Prefix;
                }
                
                // List files in the folder
                if (fileStoreLocation === 'S3') {
                    const awsCredentials = process.env.S3_FILESTORE_AWS_CREDENTIALS ? JSON.parse(process.env.S3_FILESTORE_AWS_CREDENTIALS) : null;
                    
                    const objectKeys = await listObjects(awsCredentials, bucketName, actualS3Prefix);
                    
                    // Write each file to the temporary directory using getObject
                    for (const objectKey of objectKeys) {
                        // Get relative path for local file structure
                        const relativePath = objectKey.replace(actualS3Prefix, '').replace(/^\//, ''); // Remove prefix and leading slash
                        const localFilePath = path.join(tempNodeDir, relativePath);
                        
                        // Ensure subdirectories exist
                        const fileDir = path.dirname(localFilePath);
                        lifh.ensureDirectoryExistsSync(fileDir);
                        
                        // Read file using getObject with the full object key
                        const fileBuffer = await getObject(awsCredentials, bucketName, objectKey);
                        
                        // Write file buffer to local path
                        lifh.writeFileBuffer(localFilePath, fileBuffer);
                    }
                }
                
                // Use the zipFileData helper function
                const zipFile = await lifh.zipFileData(zipFileName, tempNodeDir);
                
                // Move the zip file to downloads directory
                const tempZipPath = path.join(tempNodeDir, zipFileName);
                const finalZipPath = path.join(downloadsDirectory, zipFileName);
                if (fs.existsSync(tempZipPath)) {
                    fs.renameSync(tempZipPath, finalZipPath);
                }
                
                // Clean up temporary directory
                lifh.cleanUpDirectory(tempNodeDir);
                
                res.json({ fileName: zipFile.fileName, fileType: zipFile.fileType });
            } 
        else
        {
        if (partitionKey && fileStoreLocation === 'S3') {
            // For partitioned files, create a zip of the entire folder structure
            const zipFileName = `${node.props.alias || 'partitioned_data'}.zip`;
            
            // Create a temporary directory for this node's files
            const tempNodeDir = path.join(tempDirectory, `${nodeId}_${Date.now()}`);
            lifh.ensureDirectoryExistsSync(tempNodeDir);
            
            // List files
            const { listObjects } = require('../interfaces/AWS_S3_Interface_FileHandler.js');
            const awsCredentials = process.env.S3_FILESTORE_AWS_CREDENTIALS ? JSON.parse(process.env.S3_FILESTORE_AWS_CREDENTIALS) : null;
            const bucketName = process.env.S3_FILESTORE_BUCKET_NAME;
            const prefix = process.env.S3_FILESTORE_PREFIX;
            const s3Prefix = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/`;
            
            const objectKeys = await listObjects(awsCredentials, bucketName, s3Prefix);
            // Preserve the directory structure by removing only the s3Prefix from the full key
            const nodeFiles = objectKeys.map(key => ({ 
                name: key.replace(s3Prefix, ''),  // Get relative path from node directory
                fullKey: key  // Keep full key for reading the file
            }));
            
            // Write each file to the temporary directory
            for (const file of nodeFiles) {
                const fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, nodeId, file.name);
                const filePath = path.join(tempNodeDir, file.name);
                
                // Ensure subdirectories exist
                const fileDir = path.dirname(filePath);
                lifh.ensureDirectoryExistsSync(fileDir);
                
                // Write file buffer
                lifh.writeFileBuffer(filePath, fileBuffer);
            }
            
            // Use the zipFileData helper function
            const zipFile = await lifh.zipFileData(zipFileName, tempNodeDir);
            
            // Move the zip file to downloads directory
            const tempZipPath = path.join(tempNodeDir, zipFileName);
            const finalZipPath = path.join(downloadsDirectory, zipFileName);
            if (fs.existsSync(tempZipPath)) {
                fs.renameSync(tempZipPath, finalZipPath);
            }
            
            // Clean up temporary directory
            lifh.cleanUpDirectory(tempNodeDir);
            
            res.json({ fileName: zipFile.fileName, fileType: zipFile.fileType });
            
        } else {
            // For non-partitioned files, download single file
            // Determine file extension: agent nodes use downloadFormat, output-file nodes use fileType
            // For agents, prefer cachedPDF.downloadFormat (set at execution from persona) over node.props.downloadFormat
            const fileExtension = node.type === 'agent' 
                ? (node.props.cachedPDF?.downloadFormat || node.props.downloadFormat || (node.props.outputMode === 'tabular' ? 'csv' : 'pdf')) 
                : node.props.fileType;

            // Apply same filename logic
            let fileName = node.props.fileName;
            if (fileName) {
                // Remove any file extension 
                fileName = fileName.split('.')[0];
                // Add the file type extension
                fileName = `${fileName}.${fileExtension}`;
            } else {
                // Use alias-based naming if no fileName provided
                fileName = `${node.props.alias}.${fileExtension}`;
            }
            
            const filePath = path.join(downloadsDirectory, fileName);
            let fileBuffer;

            fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, nodeId, fileName);
            
            // Save file buffer to downloads
            lifh.writeFileBuffer(filePath, fileBuffer);

            res.json({ fileName });
            }
        }

    } catch (error) {
        console.error('Error saving file:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to start a data flow execution
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/execute/start', async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { projectType, draftDataFlow } = req.body;

    if (!projectType || !projectName || !projectVersion || !dataFlowName || !draftDataFlow) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        if (projectType.toLowerCase() === 'etl') {
            const result = await edfs.startDataFlowExecution(projectName, projectVersion, dataFlowName, draftDataFlow);

            if (!result.success) {
                return res.status(400).json({ error: result.error });
            }

            // Initialize activeJobs in session if it doesn't exist
            req.session.activeJobs = req.session.activeJobs || {};

            // Generate a reference ID (or use batchId if preferred)
            const jobReference = crypto.randomUUID();

            // Store job info in session
            req.session.activeJobs[jobReference] = {
                batchId: result.batchId,
                jobId: result.jobId,
                execEngine: result.execEngine,
                projectName,
                projectVersion,
                dataFlowName,
                startTime: Date.now(),
                nodes: result.nodes
            };

            // Recursive helper function to standardize node structure
            const standardizeNode = (node) => {
                const standardizedNode = {
                    id: node.nodeId,
                    type: node.nodeType,
                    name: node.nodeName,
                    dataFlowName: node.dataFlowName,
                    childNodes: []
                };

                // Recursively standardize child nodes if they exist
                if (Array.isArray(node.childNodes) && node.childNodes.length > 0) {
                    standardizedNode.childNodes = node.childNodes.map(childNode => standardizeNode(childNode));
                }

                return standardizedNode;
            }

            let jobStatus, nodes;
            if (result.execEngine === 'pyspark-glue') {
                jobStatus = 'RUNNING';
                nodes = [];
            } else {
                const execType = process.env.EXEC_PYSPARK_LAMBDA_EXEC_TYPE;
                if (execType === 'sync') {
                    jobStatus = 'COMPLETED';
                    nodes = result.nodes.map((n) => standardizeNode(n));
                } else {
                    jobStatus = 'RUNNING';
                    nodes = [];
                }
            }

            return res.json({
                jobReference,
                execEngine: result.execEngine,
                jobStatus,
                nodes
            });
        }

        res.status(400).json({ error: 'Unsupported project type' });

    } catch (error) {
        console.error('Error starting flow execution:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to check data flow execution status
router.get('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/execute/status', async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { jobReference } = req.query;

    // Validate session and job reference
    if (!req.session.activeJobs || !req.session.activeJobs[jobReference]) {
        return res.status(404).json({ error: 'Job not found or expired' });
    }

    const jobInfo = req.session.activeJobs[jobReference];

    // Validate project match
    if (jobInfo.projectName !== projectName || 
        jobInfo.projectVersion !== projectVersion || 
        jobInfo.dataFlowName !== dataFlowName) {
        return res.status(403).json({ error: 'Invalid job reference for this project' });
    }

    try {
        const result = await edfs.checkDataFlowStatus(projectName, projectVersion, dataFlowName, jobInfo.execEngine, jobInfo.batchId, jobInfo.jobId);

        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        // Recursive helper function to standardize node structure
        const standardizeNode = (node, executedNodesTree) => {
            // Find matching executed node in the tree
            const matchingExecutedNode = executedNodesTree.find(en => en.name === node.nodeName);
            if (!matchingExecutedNode) {
                return null;
            }

            const standardizedNode = {
                id: node.nodeId,
                name: node.nodeName,
                type: node.nodeType,
                dataFlowName: node.dataFlowName,
                childNodes: []
            };

            // Recursively standardize child nodes if they exist
            if (Array.isArray(node.childNodes) && node.childNodes.length > 0) {
                standardizedNode.childNodes = node.childNodes
                    .map(childNode => standardizeNode(childNode, matchingExecutedNode.childNodes || []))
                    .filter(node => node !== null); // Remove null entries
            }

            return standardizedNode;
        }

        // Lookup executed nodes info
        let executedNodes = [];
        for (const n of jobInfo.nodes) {
            const standardizedNode = standardizeNode(n, result.executedNodes);
            if (standardizedNode) {
                executedNodes.push(standardizedNode);
            }
        }

        // Return status and executed nodes list
        res.json({
            status: result.status,
            executedNodes
        });

    } catch (error) {
        console.error('Error checking flow status:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * Route to get data flow execution results
 */
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/execute/results', async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { jobReference, node } = req.body;

    // Validate session and job reference
    if (!req.session.activeJobs || !req.session.activeJobs[jobReference]) {
        return res.status(404).json({ error: 'Job not found or expired' });
    }

    const jobInfo = req.session.activeJobs[jobReference];

    // Validate project match
    if (jobInfo.projectName !== projectName || 
        jobInfo.projectVersion !== projectVersion || 
        jobInfo.dataFlowName !== dataFlowName) {
        return res.status(403).json({ error: 'Invalid job reference for this project' });
    }

    try {
        let result;

        if (node) {
            result = await edfs.getDataFlowNodeResult(
                projectName, 
                projectVersion, 
                dataFlowName, 
                jobInfo.execEngine, 
                jobInfo.batchId, 
                node
            );

            if (!result.success) {
                return res.status(400).json({ error: result.error });
            }

            res.json(result.result);

        } else {
            result = await edfs.getDataFlowResults(
                projectName, 
                projectVersion, 
                dataFlowName, 
                jobInfo.execEngine, 
                jobInfo.batchId, 
                jobInfo.nodes
            );

            if (!result.success) {
                return res.status(400).json({ error: result.error });
            }

            res.json(result.results);
        }

    } catch (error) {
        console.error('Error getting flow results:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

/**
 * Route to clean up a data flow execution job reference
 */
router.delete('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/execute/cleanup', async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { jobReference } = req.query;

    // Validate session and job reference
    if (!req.session.activeJobs || !req.session.activeJobs[jobReference]) {
        return res.status(404).json({ error: 'Job not found or expired' });
    }

    const jobInfo = req.session.activeJobs[jobReference];

    // Validate project match
    if (jobInfo.projectName !== projectName || 
        jobInfo.projectVersion !== projectVersion || 
        jobInfo.dataFlowName !== dataFlowName) {
        return res.status(403).json({ error: 'Invalid job reference for this project' });
    }

    try {
        // Clean up the job reference
        delete req.session.activeJobs[jobReference];
        res.json({ success: true });
        
    } catch (error) {
        console.error('Error cleaning up job reference:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Execute Node in Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/nodes/:nodeId/execute', async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { nodeData, inputData, dataFlowEnvVars, dataFlowSettings, executionResults } = req.body;

    // Standardize project type
    const projectType = (req.body.projectType || '').toLowerCase();

    if (!projectType || !projectName || !projectVersion || !dataFlowName || !nodeData || !inputData) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        let result;
        if (projectType === 'rules') {
            result = await enjs.executeNode(projectName, projectVersion, dataFlowName, nodeData, inputData);
        } else {
            result = await ens.executeNode(projectName, projectVersion, dataFlowName, nodeData, inputData, dataFlowEnvVars, dataFlowSettings, executionResults || {});
        }
        res.json(result);

    } catch (error) {
        const errorMessage = error.message;
        if (errorMessage.startsWith('[Node Execution Error]')) {
            return res.status(400).json({ error: errorMessage });
        } else {
            console.error('Error executing node:', error);
            res.status(500).json({ error: 'Internal Server Error' });
        }
    }
});

// Route to Generate Project Documentation (Async)
router.post('/projects/:projectName/:projectVersion/:projectType/documentation/generate', async (req, res) => {
    const { projectName, projectVersion, projectType } = req.params;

    if (!enableGenAI) {
        return res.status(403).json({ error: 'GenAI capabilities are currently disabled.'});
    }

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Get all dataflows in the project
        const dataFlowsList = await mip.listDataFlows(projectName, projectVersion);
        
        if (!dataFlowsList || dataFlowsList.length === 0) {
            return res.status(400).json({ error: 'No dataflows found in project' });
        }

        // Create documentation job
        const job = await mid.createDocumentationJob(projectName, projectVersion, dataFlowsList.length);
        
        // Start async documentation generation (don't await)
        generateProjectDocumentationAsync(projectName, projectVersion,projectType, job.jobId, dataFlowsList)
            .catch(err => {
                console.error('Error in async documentation generation:', err);
            });

        // Return job ID immediately for polling
        return res.json({
            success: true,
            jobId: job.jobId,
            message: 'Documentation generation started',
            totalDataFlows: dataFlowsList.length
        });

    } catch (error) {
        console.error('Error starting documentation generation:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Async function to generate project documentation in the background
async function generateProjectDocumentationAsync(projectName, projectVersion, projectType, jobId, dataFlowsList) {
    try {
        // Update job to running
        await mid.updateJobStatus(jobId, { 
            status: 'running'
        });

        // Fetch full dataflow data
        const dataFlows = [];
        
        for (const df of dataFlowsList) {
            const dataFlow = await mip.readDataFlow(projectName, projectVersion, df.name);
            
            
            dataFlows.push({
                name: df.name,
                description: dataFlow.description,
                data: dataFlow.data
            });
        }

        // Generate documentation (single LLM call for entire project)
        const documentation = await lcf.genProjectDocumentation(
            projectType,
            projectName,
            projectVersion,
            dataFlows
        );

        // Generate PDF
        const fileName = `${projectName}_${projectVersion}_ProjectDocumentation`.replace(/[^a-z0-9_-]/gi, '') + '.pdf';
        await lifh.writeFlowDocumentation(downloadsDirectory, fileName, documentation);

        // Save documentation to database
        await mid.saveProjectDocumentation(projectName, projectVersion, {
            ...documentation,
            documentationPdfFileName: fileName
        });

        // Sync documentation to knowledge base vector DB (pass dataFlows for lineage extraction)
        await kbDocSync.syncProjectDocumentationToKnowledgeBase(projectName, projectVersion, documentation, dataFlows);

        // Mark job as completed
        await mid.updateJobStatus(jobId, { 
            status: 'completed'
        });

        console.log(`Documentation generation completed for ${projectName}/${projectVersion}`);

    } catch (error) {
        console.error(`Error generating documentation for ${projectName}/${projectVersion}:`, error);
        
        // Mark job as failed
        await mid.updateJobStatus(jobId, {
            status: 'failed',
            error: error.message || 'Unknown error occurred'
        }).catch(err => console.error('Error updating failed status:', err));
    }
}

// Route to Check Documentation Job Status
router.get('/projects/:projectName/:projectVersion/documentation/status/:jobId', async (req, res) => {
    const { jobId } = req.params;

    if (!jobId) {
        return res.status(400).json({ error: 'Missing job ID' });
    }

    try {
        const job = await mid.getJobStatus(jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        return res.json({
            jobId: job.jobId,
            status: job.status,
            progress: job.progress,
            totalDataFlows: job.totalDataFlows,
            processedDataFlows: job.processedDataFlows,
            startedAt: job.startedAt,
            completedAt: job.completedAt,
            error: job.error
        });

    } catch (error) {
        console.error('Error retrieving job status:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Retrieve Project Documentation
router.get('/projects/:projectName/:projectVersion/documentation', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const documentation = await mid.readProjectDocumentation(projectName, projectVersion);

        if (documentation) {
            return res.json({
                hasDocumentation: true,
                documentation: documentation
            });
        } else {
            return res.json({
                hasDocumentation: false,
                documentation: null
            });
        }

    } catch (error) {
        console.error('Error retrieving project documentation:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Download Project Documentation PDF
router.get('/projects/:projectName/:projectVersion/documentation/download', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const documentation = await mid.readProjectDocumentation(projectName, projectVersion);
        if (!documentation || !documentation.documentationPdfFileName) {
            return res.status(404).json({ error: 'Documentation PDF not found' });
        }

        const filePath = path.join(downloadsDirectory, documentation.documentationPdfFileName);
        
        // If PDF doesn't exist on disk, regenerate it from the stored documentation
        if (!fs.existsSync(filePath)) {
            console.log(`PDF file not found at ${filePath}, regenerating...`);
            try {
                await lifh.writeFlowDocumentation(downloadsDirectory, documentation.documentationPdfFileName, documentation);
            } catch (regenerateError) {
                console.error('Error regenerating PDF:', regenerateError);
                return res.status(500).json({ error: 'PDF file not found and could not be regenerated' });
            }
        }

        res.download(filePath, documentation.documentationPdfFileName);

    } catch (error) {
        console.error('Error downloading documentation PDF:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Generate User Stories (Async)
router.post('/projects/:projectName/:projectVersion/user-stories/generate', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!enableGenAI) {
        return res.status(403).json({ error: 'GenAI capabilities are currently disabled.'});
    }

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Get all dataflows in the project
        const dataFlowsList = await mip.listDataFlows(projectName, projectVersion);
        
        if (!dataFlowsList || dataFlowsList.length === 0) {
            return res.status(400).json({ error: 'No dataflows found in project' });
        }

        // Create user stories job
        const job = await mid.createUserStoriesJob(projectName, projectVersion, dataFlowsList.length);
        
        // Start async user stories generation (don't await)
        generateUserStoriesAsync(projectName, projectVersion, job.jobId, dataFlowsList)
            .catch(err => {
                console.error('Error in async user stories generation:', err);
            });

        // Return job ID immediately for polling
        return res.json({
            success: true,
            jobId: job.jobId,
            message: 'User stories generation started',
            totalDataFlows: dataFlowsList.length
        });

    } catch (error) {
        console.error('Error starting user stories generation:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Async function to generate user stories in the background
async function generateUserStoriesAsync(projectName, projectVersion, jobId, dataFlowsList) {
    try {
        // Update job to running
        await mid.updateUserStoriesJobStatus(jobId, { 
            status: 'running'
        });

        // Fetch full dataflow data
        const dataFlows = [];
        let projectType = null;
        
        for (const df of dataFlowsList) {
            const dataFlow = await mip.readDataFlow(projectName, projectVersion, df.name);
            
            // Get project type from first dataflow
            if (!projectType && dataFlow.projectType) {
                projectType = dataFlow.projectType;
            }
            
            dataFlows.push({
                name: df.name,
                description: dataFlow.description,
                data: dataFlow.data
            });
        }

        // Generate user stories (single LLM call for entire project)
        const userStories = await lcf.genUserStories(
            projectType,
            projectName,
            projectVersion,
            dataFlows
        );

        // Generate PDF
        const fileName = `${projectName}_${projectVersion}_Requirements`.replace(/[^a-z0-9_-]/gi, '') + '.pdf';
        await lifh.writeUserStoriesDocumentation(downloadsDirectory, fileName, userStories);

        // Save user stories to database
        await mid.saveUserStories(projectName, projectVersion, {
            ...userStories,
            userStoriesPdfFileName: fileName
        });

        // Sync user stories to knowledge base vector DB
        await kbDocSync.syncUserStoriesToKnowledgeBase(projectName, projectVersion, userStories);

        // Mark job as completed
        await mid.updateUserStoriesJobStatus(jobId, { 
            status: 'completed'
        });

        console.log(`User stories generation completed for ${projectName}/${projectVersion}`);

    } catch (error) {
        console.error(`Error generating user stories for ${projectName}/${projectVersion}:`, error);
        
        // Mark job as failed
        await mid.updateUserStoriesJobStatus(jobId, {
            status: 'failed',
            error: error.message || 'Unknown error occurred'
        }).catch(err => console.error('Error updating failed status:', err));
    }
}

// Route to Check User Stories Job Status
router.get('/projects/:projectName/:projectVersion/user-stories/status/:jobId', async (req, res) => {
    const { jobId } = req.params;

    if (!jobId) {
        return res.status(400).json({ error: 'Missing job ID' });
    }

    try {
        const job = await mid.getUserStoriesJobStatus(jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        return res.json({
            jobId: job.jobId,
            status: job.status,
            progress: job.progress,
            totalDataFlows: job.totalDataFlows,
            processedDataFlows: job.processedDataFlows,
            startedAt: job.startedAt,
            completedAt: job.completedAt,
            error: job.error
        });

    } catch (error) {
        console.error('Error retrieving user stories job status:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Retrieve User Stories
router.get('/projects/:projectName/:projectVersion/user-stories', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const userStoriesData = await mid.readUserStories(projectName, projectVersion);

        if (userStoriesData) {
            return res.json({
                hasUserStories: true,
                userStories: userStoriesData.userStories,
                userStoriesPdfFileName: userStoriesData.userStoriesPdfFileName,
                lastUserStoriesGenerated: userStoriesData.lastUserStoriesGenerated
            });
        } else {
            return res.json({
                hasUserStories: false,
                userStories: null
            });
        }

    } catch (error) {
        console.error('Error retrieving user stories:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Update User Story
router.put('/projects/:projectName/:projectVersion/user-stories/:dataFlowName/:storyId', async (req, res) => {
    const { projectName, projectVersion, dataFlowName, storyId } = req.params;
    const { field, value } = req.body;

    if (!projectName || !projectVersion || !dataFlowName || !storyId || !field || value === undefined) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    if (field !== 'storyDetails' && field !== 'acceptanceCriteria' && field !== 'testCases') {
        return res.status(400).json({ error: 'Invalid field. Only storyDetails, acceptanceCriteria, and testCases can be updated.' });
    }

    try {
        // Update in MongoDB
        await mid.updateUserStory(projectName, projectVersion, dataFlowName, storyId, field, value);

        // Trigger incremental vector DB update (async, non-blocking)
        // Get the updated story data to re-vectorize
        const userStories = await mid.getUserStories(projectName, projectVersion);
        
        if (userStories && userStories.dataFlows) {
            // Find the specific story that was updated
            for (const dataFlow of userStories.dataFlows) {
                if (dataFlow.dataFlowName === dataFlowName && dataFlow.features) {
                    for (const feature of dataFlow.features) {
                        if (feature.userStories) {
                            const updatedStory = feature.userStories.find(s => s.storyId === storyId);
                            if (updatedStory) {
                                // Re-vectorize this story asynchronously (don't await)
                                kbDocSync.syncSingleUserStoryToKnowledgeBase(
                                    projectName,
                                    projectVersion,
                                    dataFlowName,
                                    feature.featureName,
                                    updatedStory
                                ).catch(err => {
                                    console.error(`⚠ Incremental vector sync failed for story ${storyId}:`, err.message);
                                });
                                break;
                            }
                        }
                    }
                }
            }
        }

        return res.json({
            success: true,
            message: 'User story updated successfully'
        });

    } catch (error) {
        console.error('Error updating user story:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Download User Stories PDF
router.get('/projects/:projectName/:projectVersion/user-stories/download', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const userStoriesData = await mid.readUserStories(projectName, projectVersion);

        if (!userStoriesData || !userStoriesData.userStoriesPdfFileName) {
            return res.status(404).json({ error: 'User stories PDF not found' });
        }

        const filePath = path.join(downloadsDirectory, userStoriesData.userStoriesPdfFileName);
        
        // If PDF doesn't exist on disk, regenerate it from the stored user stories
        if (!fs.existsSync(filePath)) {
            console.log(`PDF file not found at ${filePath}, regenerating...`);
            try {
                await lifh.writeUserStoriesDocumentation(downloadsDirectory, userStoriesData.userStoriesPdfFileName, userStoriesData);
            } catch (regenerateError) {
                console.error('Error regenerating PDF:', regenerateError);
                return res.status(500).json({ error: 'PDF file not found and could not be regenerated' });
            }
        }

        res.download(filePath, userStoriesData.userStoriesPdfFileName);

    } catch (error) {
        console.error('Error downloading user stories PDF:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Generate Lineage
router.post('/projects/:projectName/:projectVersion/lineage/generate', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!enableGenAI) {
        return res.status(403).json({ error: 'GenAI capabilities are currently disabled.' });
    }

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        // Get all dataflows in the project
        const dataFlowsList = await mip.listDataFlows(projectName, projectVersion);
        
        if (!dataFlowsList || dataFlowsList.length === 0) {
            return res.status(404).json({ error: 'No dataflows found in project' });
        }

        // Create a job to track progress
        const job = await mid.createLineageJob(projectName, projectVersion, dataFlowsList.length);

        // Start async lineage generation
        generateLineageAsync(projectName, projectVersion, job.jobId, dataFlowsList);

        return res.json({
            success: true,
            message: 'Lineage generation started',
            jobId: job.jobId,
            totalDataFlows: dataFlowsList.length
        });

    } catch (error) {
        console.error('Error starting lineage generation:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Async function to generate lineage in the background
async function generateLineageAsync(projectName, projectVersion, jobId, dataFlowsList) {
    try {
        // Update job to running
        await mid.updateLineageJobStatus(jobId, { 
            status: 'running'
        });

        // Generate lineage for each flow
        const lineageResults = [];
        
        for (let i = 0; i < dataFlowsList.length; i++) {
            const df = dataFlowsList[i];
            
            try {
                // Fetch full dataflow data
                const dataFlow = await mip.readDataFlow(projectName, projectVersion, df.name);
                
                // Generate lineage for this flow
                const flowLineage = await lcf.genFlowLineage(
                    projectName,
                    projectVersion,
                    dataFlow.name,
                    dataFlow.description,
                    dataFlow.data.flow
                );

                lineageResults.push(flowLineage);

                // Update progress
                const progress = Math.round(((i + 1) / dataFlowsList.length) * 100);
                await mid.updateLineageJobStatus(jobId, {
                    progress,
                    processedDataFlows: i + 1
                });

            } catch (flowError) {
                console.error(`Error generating lineage for flow ${df.name}:`, flowError);
                // Continue with other flows even if one fails
                lineageResults.push({
                    flowName: df.name,
                    mermaidDiagram: 'graph LR\n    Error["Error generating lineage"]',
                    summary: 'An error occurred while generating lineage for this flow.'
                });
            }
        }

        // Save lineage data to database
        await mid.saveLineageData(projectName, projectVersion, lineageResults);

        // Mark job as completed
        await mid.updateLineageJobStatus(jobId, { 
            status: 'completed'
        });

        console.log(`Lineage generation completed for ${projectName}/${projectVersion}`);

    } catch (error) {
        console.error(`Error generating lineage for ${projectName}/${projectVersion}:`, error);
        
        // Mark job as failed
        await mid.updateLineageJobStatus(jobId, {
            status: 'failed',
            error: error.message || 'Unknown error occurred'
        }).catch(err => console.error('Error updating failed status:', err));
    }
}

// Route to Check Lineage Job Status
router.get('/projects/:projectName/:projectVersion/lineage/status/:jobId', async (req, res) => {
    const { jobId } = req.params;

    if (!jobId) {
        return res.status(400).json({ error: 'Missing job ID' });
    }

    try {
        const job = await mid.getLineageJobStatus(jobId);

        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        return res.json({
            jobId: job.jobId,
            status: job.status,
            progress: job.progress,
            totalDataFlows: job.totalDataFlows,
            processedDataFlows: job.processedDataFlows,
            startedAt: job.startedAt,
            completedAt: job.completedAt,
            error: job.error
        });

    } catch (error) {
        console.error('Error retrieving lineage job status:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Retrieve Lineage Data
router.get('/projects/:projectName/:projectVersion/lineage', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const lineageData = await mid.readLineageData(projectName, projectVersion);

        if (lineageData) {
            return res.json({
                hasLineage: true,
                lineage: lineageData.lineage,
                lastLineageGenerated: lineageData.lastLineageGenerated
            });
        } else {
            return res.json({
                hasLineage: false,
                lineage: null
            });
        }

    } catch (error) {
        console.error('Error retrieving lineage data:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});



// Route to Upload File for AI ChatBot
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/chat/upload', upload.single('file'), async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { file } = req;

    if (!enableGenAI) {
        return res.status(403).json({ error: 'GenAI capabilities are currently disabled.'});
    }

    if (!projectName || !projectVersion || !file) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const fileName = file.originalname;
        const filePath = file.path;
        const fileExtension = path.extname(fileName).toLowerCase().replace('.', '');

        // Determine file type based on extension
        let fileType;
        switch (fileExtension) {
            case 'docx':
                fileType = 'docx';
                break;
            case 'pdf':
                fileType = 'pdf';
                break;
            case 'txt':
                fileType = 'utf8';
                break;
            case 'json':
                fileType = 'json';
                break;
            case 'csv':
                fileType = 'csv';
                break;
            case 'xlsx':
            case 'xlsm':
                fileType = 'xlsx';
                break;
            default:
                return res.status(400).json({ error: 'Unsupported file type. Supported types: .docx, .pdf, .txt, .json, .csv, .xlsx' });
        }

        // Read and parse the file
        const fileBuffer = fs.readFileSync(filePath);
        let fileContent;

        try {
            // Use extractFullText=true for AI chat context (7th parameter)
            fileContent = await fp.parseFileData(fileBuffer, fileType, ',', true, null, null, true);
            
            // For structured data (arrays/objects), convert to readable text
            if (typeof fileContent === 'object') {
                fileContent = JSON.stringify(fileContent, null, 2);
            }
        } catch (parseError) {
            console.error('Error parsing file:', parseError);
            return res.status(400).json({ error: 'Failed to parse the uploaded file' });
        }

        // Clean up the uploaded file
        fs.unlinkSync(filePath);

        res.json({ 
            fileName,
            fileContent,
            success: true 
        });

    } catch (error) {
        console.error('Error processing uploaded file:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Generate Node Description in Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/nodes/:nodeId/description', async (req, res) => {
    const { projectName, projectVersion, dataFlowName, nodeId } = req.params;
    const { nodeData, outputData } = req.body;

    if (!enableGenAI) {
        return res.status(403).json({ error: 'GenAI capabilities are currently disabled.'});
    }

    if (!projectName || !projectVersion || !dataFlowName || !nodeId || !nodeData) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const description = await lcf.genNodeDescription(nodeData, outputData);
        res.json({            
            nodeId,
            description
        });

    } catch (error) {
        console.error('Error generating node description:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}); 

// Route to Fix SQL Query Issues
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/nodes/:nodeId/analyze-sql', async (req, res) => {
    const { projectName, projectVersion, dataFlowName, nodeId } = req.params;
    const { action, nodeData, inputData, dataFlowSettings } = req.body;

    if (!enableGenAI) {
        return res.status(403).json({ error: 'GenAI capabilities are currently disabled.'});
    }

    if (!projectName || !projectVersion || !dataFlowName || !nodeId || !nodeData) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const analysis = await lcf.analyzeSQLQuery(action, nodeData, inputData, dataFlowSettings);
        res.json({            
            nodeId,
            analysis
        });

    } catch (error) {
        console.error('Error fixing node SQL query:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}); 

// Route to update Dataflow Name and description
router.put('/projects/:projectName/dataflow/:id', checkRoleAccess, async (req, res) => {
    const { projectName, id } = req.params;
    const { updateData } = req.body;

    if (!projectName || !id) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mip.updateDetails(projectName, id, updateData);

        if (!result) {
            return res.status(404).json({ error: 'Data flow not found' });
        }
        res.sendStatus(200);

    } catch (error) {
        console.error('Error updating data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
})

// Route to update Project description
router.put('/projects/:projectName/:id', checkRoleAccess, async (req, res) => {
    const { projectName, id } = req.params;
    const { updateData } = req.body;

    if (!projectName || !id) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mip.updateDetails(projectName, id, updateData);

        if (!result) {
            return res.status(404).json({ error: 'Project not found' });
        }
        res.json(updateData);

    } catch (error) {
        console.error('Error updating project:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
})

// Route to duplicate Data Flow in Project
router.post('/projects/:projectName/:projectVersion/dataflows/:dataFlowName/duplicate', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion, dataFlowName } = req.params;
    const { newDataFlowName } = req.body;
    const userId = req.headers['user-id'] || req.headers['x-user-id'] || 'system';

    if (!projectName || !projectVersion || !dataFlowName) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mip.duplicateDataFlow(projectName, projectVersion, dataFlowName, newDataFlowName, userId);
        res.status(200).json(result);
    } catch (error) {
        console.error('Error duplicating data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to lock Data Flow in Project
router.post('/projects/:projectName/dataflows/:dataFlowName/lock', async (req, res) => {
    const { projectName, dataFlowName } = req.params;
    const { lockedByUser, lockDataflow } = req.body;

    if (!projectName || !dataFlowName) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mip.lockDataflow(projectName, dataFlowName, lockedByUser, lockDataflow);
        res.status(200).json(result);
    } catch (error) {
        console.error('Error duplicating data flow:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;