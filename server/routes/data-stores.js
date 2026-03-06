// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs').promises;
const path = require('path');
const pLimit = require('p-limit');

// Import interfaces
const dataStoresInterface = require('../interfaces/MongoDB_Interface_DataStores');
const postgresDataStoresInterface = require('../interfaces/PostgreSQL_Interface_DataStores');
const postgresDocumentQnAInterface = require('../interfaces/PostgreSQL_Interface_DocumentQnA');
const postgresDocumentMetadataInterface = require('../interfaces/PostgreSQL_Interface_DocumentMetadata');
const s3Interface = require('../interfaces/AWS_S3_Interface_DataStore');

// Import utilities
const dataStoreEmbedding = require('../utilities/dataStoreEmbedding');
const documentQnAProcessor = require('../utilities/documentQnAProcessor');

// Configure multer for file uploads
const upload = multer({
    dest: path.join(__dirname, '../uploads/data-stores/'),
    limits: {
        fileSize: parseInt(process.env.DATA_STORE_MAX_FILE_SIZE_MB || 100) * 1024 * 1024 // Convert MB to bytes
    }
});

/**
 * GET /data-stores/:projectName/:projectVersion
 * List all data stores for a project
 */
router.get('/data-stores/:projectName/:projectVersion', async (req, res) => {
    try {
        const { projectName, projectVersion } = req.params;
        
        // Get all stores where this project has access
        const stores = await dataStoresInterface.getAllDataStores(projectName, projectVersion);
        
        res.json(stores);
        
    } catch (error) {
        console.error('Error listing data stores:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to list data stores' });
    }
});

/**
 * GET /data-stores/:projectName/:projectVersion/:storeName
 * Get a specific data store
 */
router.get('/data-stores/:projectName/:projectVersion/:storeName', async (req, res) => {
    try {
        const { projectName, projectVersion, storeName } = req.params;
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            return res.status(403).json({ error: 'Access denied to this data store' });
        }
        
        const store = await dataStoresInterface.getDataStore(storeName);
        
        if (!store) {
            return res.status(404).json({ error: `Data store not found: ${storeName}` });
        }
        
        res.json(store);
        
    } catch (error) {
        console.error('Error getting data store:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to get data store' });
    }
});

/**
 * POST /data-stores/:projectName/:projectVersion
 * Create a new data store
 * Body: { storeName, description, customAttributesSchema }
 */
router.post('/data-stores/:projectName/:projectVersion', async (req, res) => {
    try {
        const { projectName, projectVersion } = req.params;
        const { storeName, description, customAttributesSchema } = req.body;
        const userId = req.user?.id || req.user?.userId || 'system';
        
        // Validate input
        if (!storeName || storeName.trim().length === 0) {
            return res.status(400).json({ error: 'Store name is required' });
        }
        
        // Initialize PostgreSQL tables
        await postgresDocumentMetadataInterface.createDocumentMetadataTable();
        await postgresDataStoresInterface.createDataStoreTable(storeName);
        await postgresDocumentQnAInterface.createDocumentQnATable();
        
        // Create store in MongoDB with initial project access
        await dataStoresInterface.createDataStore(
            storeName,
            description,
            customAttributesSchema || [],
            projectName,
            projectVersion,
            userId
        );
        
        res.status(201).json({
            message: 'Data store created successfully',
            storeName
        });
        
    } catch (error) {
        console.error('Error creating data store:', error);
        
        if (error.message.includes('already exists')) {
            return res.status(409).json({ error: error.message });
        }
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to create data store' });
    }
});

/**
 * DELETE /data-stores/:projectName/:projectVersion/:storeName
 * Delete a data store and its PostgreSQL table, or remove project access
 * Query params: removeAccess=true to only remove project access without deleting data
 */
router.delete('/data-stores/:projectName/:projectVersion/:storeName', async (req, res) => {
    try {
        const { projectName, projectVersion, storeName } = req.params;
        const removeAccessOnly = req.query.removeAccess === 'true';
        const userId = req.user?.id || req.user?.userId || 'system';
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            return res.status(403).json({ error: 'Access denied to this data store' });
        }
        
        // Verify store exists
        const store = await dataStoresInterface.getDataStore(storeName);
        
        if (!store) {
            return res.status(404).json({ error: `Data store not found: ${storeName}` });
        }
        
        // If only removing access, don't delete physical data
        if (removeAccessOnly) {
            await dataStoresInterface.removeProjectAccess(storeName, projectName, projectVersion, userId);
            return res.status(200).json({ message: 'Project access removed from data store' });
        }
        
        // Full deletion: check if this is the last project with access
        const projectsWithAccess = store.authorizedProjects || [];
        const isLastProject = projectsWithAccess.length === 1 && 
            projectsWithAccess[0].projectName === projectName && 
            projectsWithAccess[0].projectVersion === projectVersion;
        
        // When user chooses delete permanently, always delete PostgreSQL and S3 data
        // Delete from PostgreSQL data_store table (Search embeddings)
        await postgresDataStoresInterface.dropDataStoreTable(storeName);
        
        // Delete from PostgreSQL document_qna_embeddings table (Q&A chunks) 
        // Note: With ON DELETE CASCADE, this happens automatically when metadata is deleted
        
        // Delete all document metadata for this store (will cascade to embeddings)
        try {
            await postgresDocumentMetadataInterface.deleteStoreMetadata(storeName);
            console.log(`Deleted all metadata for store: ${storeName}`);
        } catch (metadataError) {
            console.warn('Metadata cleanup failed:', metadataError.message);
        }
        
        // Delete all S3 files for this store
        try {
            await s3Interface.deleteFiles(storeName);
            console.log(`Deleted all files from S3 for store: ${storeName}`);
        } catch (s3Error) {
            console.warn('S3 cleanup failed (store may not have files):', s3Error.message);
        }
        
        // Delete from MongoDB or just remove project access
        if (isLastProject) {
            // This was the last project, delete the MongoDB record entirely
            await dataStoresInterface.deleteDataStore(storeName);
        } else {
            // Other projects still have references, just remove this project's access
            await dataStoresInterface.removeProjectAccess(storeName, projectName, projectVersion, userId);
        }
        
        res.status(200).json({ message: 'Data store deleted successfully' });
        
    } catch (error) {
        console.error('Error deleting data store:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to delete data store' });
    }
});

/**
 * GET /data-stores/:projectName/:projectVersion/:storeName/files
 * List all files in a data store
 * Uses MongoDB as source of truth, enriched with PostgreSQL metadata based on capabilities
 */
router.get('/data-stores/:projectName/:projectVersion/:storeName/files', async (req, res) => {
    try {
        const { projectName, projectVersion, storeName } = req.params;
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            return res.status(403).json({ error: 'Access denied to this data store' });
        }
        
        // Verify store exists and get store-level capabilities
        const store = await dataStoresInterface.getDataStore(storeName);
        
        if (!store) {
            return res.status(404).json({ error: `Data store not found: ${storeName}` });
        }
        
        // Get files from MongoDB registry (source of truth for "what files exist")
        const mongoFiles = await dataStoresInterface.listFiles(storeName);
        
        // Enrich each file with PostgreSQL metadata from both search and Q&A tables
        const enrichedFiles = await Promise.all(mongoFiles.map(async (file) => {
            const enrichedFile = {
                file_name: file.fileName,
                createdAt: file.createdAt,
                store_name: storeName
            };
            
            // Get metadata from data_store table (search capability)
            try {
                const searchMetadata = await postgresDataStoresInterface.getFileMetadata(storeName, file.fileName);
                if (searchMetadata) {
                    enrichedFile.file_path = searchMetadata.file_path;
                    enrichedFile.file_type = searchMetadata.file_type;
                    if (searchMetadata.description_text) {
                        enrichedFile.description_text = searchMetadata.description_text;
                    }
                    enrichedFile.custom_attributes = searchMetadata.custom_attributes;
                }
            } catch (error) {
                console.warn(`Could not get search metadata for ${file.fileName}:`, error.message);
            }
            
            // Get chunk count and metadata from document_qna_embeddings table (Q&A capability)
            try {
                const qaMetadata = await postgresDocumentQnAInterface.getFileChunkCount(storeName, file.fileName);
                enrichedFile.chunk_count = qaMetadata.count;
                
                // Use Q&A metadata if Search metadata not available
                if (!enrichedFile.file_type && qaMetadata.file_type) {
                    enrichedFile.file_type = qaMetadata.file_type;
                }
                if (!enrichedFile.description_text && qaMetadata.description_text) {
                    enrichedFile.description_text = qaMetadata.description_text;
                }
            } catch (error) {
                console.warn(`Could not get chunk count for ${file.fileName}:`, error.message);
                enrichedFile.chunk_count = 0;
            }
            
            return enrichedFile;
        }));
        
        res.json(enrichedFiles);
        
    } catch (error) {
        console.error('Error listing data store files:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to list data store files' });
    }
});

/**
 * POST /data-stores/:projectName/:projectVersion/:storeName/upload-batch
 * Upload multiple files to a data store with parallel processing and SSE streaming
 * Body: multipart/form-data with multiple 'files' fields
 * 
 * Progress Pattern (Standard for all operations):
 * - 5%: Initialization
 * - 10-100%: File processing (with per-file status tracking)
 *   - Per file: 10% (upload) → 20% (parse) → 25-55% (analyze/describe/embed) 
 *              → 60-70% (store search) → 75-85% (process Q&A) → 90% (finalize) → 100%
 *   - Granular stages during 25-55%: analyze → describe → custom attributes → embeddings
 * - 100%: Complete
 */
router.post('/data-stores/:projectName/:projectVersion/:storeName/upload-batch', upload.array('files', 20), async (req, res) => {
    const tempFilePaths = [];
    
    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Content-Encoding', 'none');
    
    req.socket.setTimeout(0);
    res.write(`:ok\n\n`);
    if (res.flush) res.flush();
    
    const sendProgress = (progress, status, message = '', currentFile = '', fileStatuses = null) => {
        const payload = { progress, status, message, currentFile };
        if (fileStatuses) payload.fileStatuses = fileStatuses;
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
        if (res.flush) res.flush();
    };
    
    try {
        const { projectName, projectVersion, storeName } = req.params;
        
        if (!req.files || req.files.length === 0) {
            sendProgress(0, 'error', 'No files uploaded');
            res.end();
            return;
        }
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            sendProgress(0, 'error', 'Project does not have access to this data store');
            res.end();
            return;
        }
        
        // Get store info
        const store = await dataStoresInterface.getDataStore(storeName);
        if (!store) {
            sendProgress(0, 'error', 'Data store not found');
            res.end();
            return;
        }
        
        sendProgress(5, 'starting', `Processing ${req.files.length} file(s)...`);
        
        // Set up parallel processing with concurrency limit
        const limit = pLimit(5);
        const fileStatuses = {};
        
        // Initialize file statuses
        req.files.forEach(file => {
            const fileName = file.originalname;
            fileStatuses[fileName] = { status: 'pending', progress: 0, message: 'Waiting to start...' };
            tempFilePaths.push(file.path);
        });
        
        let completedFiles = 0;
        const totalFiles = req.files.length;
        
        // Create array of promises with concurrency control
        const uploadPromises = req.files.map((file) => 
            limit(async () => {
                const fileName = file.originalname;
                const tempFilePath = file.path;
                const fileType = path.extname(fileName).slice(1).toLowerCase();
                
                try {
                    // Check if file already exists
                    const existingFile = await dataStoresInterface.getFile(storeName, fileName);
                    if (existingFile) {
                        fileStatuses[fileName] = { 
                            status: 'error', 
                            progress: 100, 
                            message: 'File already exists' 
                        };
                        completedFiles++;
                        sendProgress(
                            Math.floor((completedFiles / totalFiles) * 100),
                            'processing',
                            `Processing ${completedFiles} of ${totalFiles} files`,
                            '',
                            fileStatuses
                        );
                        return;
                    }
                    
                    // Update status: Uploading to S3
                    fileStatuses[fileName] = { status: 'processing', progress: 10, message: 'Uploading to storage...' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    const s3Path = await s3Interface.createFile(storeName, fileName, tempFilePath);
                    
                    let chunkCount = 0;
                    let description = '';
                    let customAttributes = {};
                    
                    // Generate description and custom attributes with detailed progress
                    // Create progress callback to map internal processing to file status
                    const progressCallback = (stage, internalProgress) => {
                        // Map internal progress (10-80%) to our range (25-55%)
                        let mappedProgress = 25;
                        let message = 'Processing...';
                        
                        if (internalProgress <= 20) {
                            mappedProgress = 25;
                            message = 'Analyzing file content...';
                        } else if (internalProgress <= 40) {
                            mappedProgress = 30;
                            message = 'Generating description...';
                        } else if (internalProgress <= 60) {
                            mappedProgress = 40;
                            message = 'Extracting custom attributes...';
                        } else if (internalProgress <= 80) {
                            mappedProgress = 50;
                            message = 'Creating embeddings...';
                        } else {
                            mappedProgress = 55;
                            message = 'Finalizing analysis...';
                        }
                        
                        fileStatuses[fileName] = { status: 'processing', progress: mappedProgress, message };
                        sendProgress(
                            Math.floor((completedFiles / totalFiles) * 100),
                            'processing',
                            `Processing ${completedFiles + 1} of ${totalFiles} files`,
                            fileName,
                            fileStatuses
                        );
                    };
                    
                    // Initial status
                    fileStatuses[fileName] = { status: 'processing', progress: 25, message: 'Analyzing file content...' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    const result = await dataStoreEmbedding.processFileForDataStore(
                        tempFilePath,
                        fileName,
                        fileType,
                        store.customAttributesSchema || [],
                        progressCallback
                    );
                    
                    description = result.description;
                    customAttributes = result.customAttributes;
                    const fileContentText = result.fileContentText; // Reuse parsed content from dataStoreEmbedding
                    
                    // Store metadata first to get document_id
                    fileStatuses[fileName] = { status: 'processing', progress: 58, message: 'Storing metadata...' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    const documentId = await postgresDocumentMetadataInterface.storeDocumentMetadata(
                        storeName,
                        fileName,
                        s3Path,
                        fileType,
                        description
                    );
                    
                    // Store search data
                    fileStatuses[fileName] = { status: 'processing', progress: 60, message: 'Storing search data...' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    await postgresDataStoresInterface.storeDataStoreFileEmbedding(
                        documentId,
                        customAttributes,
                        result.embedding,
                        result.fileMetadata
                    );
                    
                    fileStatuses[fileName] = { status: 'processing', progress: 70, message: 'Search data stored' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    // Process for Q&A
                    // Create progress callback for Q&A processing
                    const qnaProgressCallback = (stage, internalProgress, message) => {
                        // Map Q&A internal progress (0-100%) to our range (75-85%)
                        const mappedProgress = 75 + Math.floor(internalProgress / 100 * 10);
                        const statusMessage = message || 'Processing for Q&A...';
                        
                        fileStatuses[fileName] = { 
                            status: 'processing', 
                            progress: mappedProgress, 
                            message: statusMessage 
                        };
                        sendProgress(
                            Math.floor((completedFiles / totalFiles) * 100),
                            'processing',
                            `Processing ${completedFiles + 1} of ${totalFiles} files`,
                            fileName,
                            fileStatuses
                        );
                    };
                    
                    // Initial Q&A status
                    fileStatuses[fileName] = { status: 'processing', progress: 75, message: 'Chunking document...' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    const qnaResult = await documentQnAProcessor.processDocumentForQnA(
                        fileContentText,
                        documentId,
                        qnaProgressCallback
                    );
                    
                    chunkCount = qnaResult.chunkCount || 0;
                    
                    // Q&A complete
                    fileStatuses[fileName] = { status: 'processing', progress: 85, message: `Q&A ready (${chunkCount} chunks)` };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    // Add to MongoDB
                    fileStatuses[fileName] = { status: 'processing', progress: 90, message: 'Updating database...' };
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Processing ${completedFiles + 1} of ${totalFiles} files`,
                        fileName,
                        fileStatuses
                    );
                    
                    const fileCreatedAt = new Date().toISOString();
                    await dataStoresInterface.addFile(storeName, {
                        fileName,
                        createdAt: fileCreatedAt
                    });
                    
                    // Clean up temp file
                    await fs.unlink(tempFilePath);
                    
                    // Update status: Complete
                    fileStatuses[fileName] = { status: 'complete', progress: 100, message: 'Complete' };
                    completedFiles++;
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'processing',
                        `Completed ${completedFiles} of ${totalFiles} files`,
                        '',
                        fileStatuses
                    );
                    
                } catch (fileError) {
                    console.error(`Error uploading file ${fileName}:`, fileError);
                    fileStatuses[fileName] = { 
                        status: 'error', 
                        progress: 100, 
                        message: `Failed: ${fileError.message}` 
                    };
                    completedFiles++;
                    sendProgress(
                        Math.floor((completedFiles / totalFiles) * 100),
                        'warning',
                        `Warning: Failed to upload ${fileName}`,
                        '',
                        fileStatuses
                    );
                    
                    // Clean up temp file on error
                    try {
                        await fs.unlink(tempFilePath);
                    } catch (unlinkError) {
                        console.error('Error cleaning up temp file:', unlinkError);
                    }
                }
            })
        );
        
        // Wait for all files to be processed
        await Promise.allSettled(uploadPromises);
        
        sendProgress(100, 'complete', 'All files processed', '', null);
        res.end();
        
    } catch (error) {
        console.error('Error in batch upload:', error);
        
        // Clean up temp files on error
        for (const tempFilePath of tempFilePaths) {
            try {
                await fs.unlink(tempFilePath);
            } catch (unlinkError) {
                console.error('Error cleaning up temp file:', unlinkError);
            }
        }
        
        sendProgress(0, 'error', error.message || 'Failed to upload files');
        res.end();
    }
});

/**
 * DELETE /data-stores/:projectName/:projectVersion/:storeName/files/:fileName
 * Delete a file from a data store
 */
router.delete('/data-stores/:projectName/:projectVersion/:storeName/files/:fileName', async (req, res) => {
    try {
        const { projectName, projectVersion, storeName, fileName } = req.params;
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            return res.status(403).json({ error: 'Access denied to this data store' });
        }
        
        // Verify store exists and get store-level capabilities
        const store = await dataStoresInterface.getDataStore(storeName);
        
        if (!store) {
            return res.status(404).json({ error: `Data store not found: ${storeName}` });
        }
        
        // Check if file exists in MongoDB (minimal reference)
        const fileRef = await dataStoresInterface.getFile(storeName, fileName);
        
        if (!fileRef) {
            return res.status(404).json({ error: `File not found: ${fileName}` });
        }
        
        // Get document_id from metadata table
        const documentId = await postgresDocumentMetadataInterface.getDocumentId(storeName, fileName);
        
        if (documentId) {
            // Delete from PostgreSQL data_store table (search embeddings)
            try {
                await postgresDataStoresInterface.deleteDataStoreFile(documentId);
                console.log(`Deleted ${fileName} from data_store embeddings`);
            } catch (pgError) {
                console.warn('PostgreSQL data_store deletion failed:', pgError.message);
            }
            
            // Delete from PostgreSQL document_qna_embeddings table (Q&A chunks)
            try {
                await postgresDocumentQnAInterface.deleteDocumentChunks(documentId);
                console.log(`Deleted Q&A chunks for ${fileName}`);
            } catch (pgError) {
                console.warn('PostgreSQL document_qna deletion failed:', pgError.message);
            }
            
            // Delete document metadata (will cascade to embeddings if foreign keys set up)
            try {
                await postgresDocumentMetadataInterface.deleteDocumentMetadata(storeName, fileName);
                console.log(`Deleted metadata for ${fileName}`);
            } catch (pgError) {
                console.warn('PostgreSQL metadata deletion failed:', pgError.message);
            }
        }
        
        // Delete from S3 using data store structure
        try {
            await s3Interface.deleteFiles(storeName, fileName);
        } catch (s3Error) {
            console.warn('S3 file deletion failed (may not exist):', s3Error.message);
        }
        
        // Delete minimal file reference from MongoDB
        await dataStoresInterface.deleteFile(storeName, fileName);
        
        res.status(200).json({ message: 'File deleted successfully' });
        
    } catch (error) {
        console.error('Error deleting file:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to delete file' });
    }
});

/**
 * GET /data-stores/all
 * Get all data stores across all projects
 */
router.get('/data-stores/all', async (req, res) => {
    try {
        const stores = await dataStoresInterface.getAllDataStores();
        res.json(stores);
    } catch (error) {
        console.error('Error getting all data stores:', error);
        res.status(500).json({ error: 'Failed to get all data stores' });
    }
});

/**
 * POST /data-stores/import
 * Import data stores to projects
 * Body: { imports: [{ storeName, targetProjects: [{ projectName, projectVersion }] }] }
 */
router.post('/data-stores/import', async (req, res) => {
    try {
        const { imports } = req.body;
        const userId = req.user?.id || req.user?.userId || 'system';
        
        if (!imports || !Array.isArray(imports)) {
            return res.status(400).json({ error: 'Invalid imports array' });
        }
        
        const importResults = await dataStoresInterface.importDataStoresToProjects(imports, userId);
        
        res.status(200).json({
            message: 'Import completed',
            results: importResults.results,
            summary: importResults.summary
        });
    } catch (error) {
        console.error('Error importing data stores:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to import data stores' });
    }
});

/**
 * PUT /data-stores/:projectName/:projectVersion/:storeName/description
 * Update data store description
 * Body: { description }
 */
router.put('/data-stores/:projectName/:projectVersion/:storeName/description', async (req, res) => {
    try {
        const { projectName, projectVersion, storeName } = req.params;
        const { description } = req.body;
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            return res.status(403).json({ error: 'Project does not have access to this data store' });
        }
        
        // Validate input
        if (description === undefined || description === null) {
            return res.status(400).json({ error: 'Description is required' });
        }
        
        // Verify store exists
        const currentStore = await dataStoresInterface.getDataStore(storeName);
        if (!currentStore) {
            return res.status(404).json({ error: `Data store not found: ${storeName}` });
        }
        
        // Update description in MongoDB
        const result = await dataStoresInterface.updateDataStoreDescription(
            storeName, 
            description
        );
        
        return res.json({
            message: 'Data store updated successfully',
            dataStore: result
        });
        
    } catch (error) {
        console.error('Error updating data store:', error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: error.message });
        }
        return res.status(500).json({ error: 'Failed to update data store' });
    }
});

/**
 * PUT /data-stores/:projectName/:projectVersion/:storeName/attributes
 * Update data store custom attributes schema with SSE streaming for reprocessing progress
 * Body: { customAttributesSchema }
 * 
 * Progress Pattern (Standard for all operations):
 * - 5%: Initialization
 * - 10%: Loading files
 * - 10-95%: Reprocessing files in parallel (5 concurrent)
 *   - Per file: 0% → 30% → 60% → 90% → 100%
 * - 95%: Updating schema metadata
 * - 100%: Complete
 */
router.put('/data-stores/:projectName/:projectVersion/:storeName/attributes', async (req, res) => {
    try {
        const { projectName, projectVersion, storeName } = req.params;
        const { customAttributesSchema } = req.body;
        
        // Check if project has access to this store
        const hasAccess = await dataStoresInterface.hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            return res.status(403).json({ error: 'Project does not have access to this data store' });
        }
        
        // Validate input
        if (!Array.isArray(customAttributesSchema)) {
            return res.status(400).json({ error: 'Custom attributes schema must be an array' });
        }
        
        // Update custom attributes schema in MongoDB
        const result = await dataStoresInterface.updateDataStoreAttributes(storeName, customAttributesSchema);
        
        // Set up SSE headers for streaming progress
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('Content-Encoding', 'none');
        
        req.socket.setTimeout(0);
        
        // Send initial connection confirmation
        res.write(`:ok\n\n`);
        if (res.flush) res.flush();
        
        // Helper to send SSE messages
        const sendProgress = (progress, status, message = '', currentFile = '', fileStatuses = null) => {
            const payload = { progress, status, message, currentFile };
            if (fileStatuses) payload.fileStatuses = fileStatuses;
            res.write(`data: ${JSON.stringify(payload)}\n\n`);
            if (res.flush) res.flush();
        };
        
        // If no attributes to reprocess, complete immediately
        if (customAttributesSchema.length === 0) {
            sendProgress(100, 'complete', 'Attributes updated successfully (no files to reprocess)');
            res.end();
            return;
        }
        
        try {
            sendProgress(5, 'starting', 'Loading files to reprocess...');
            
            // Get all files from PostgreSQL
            const files = await postgresDataStoresInterface.listDataStoreFiles(storeName);
            
            if (files.length === 0) {
                sendProgress(100, 'complete', 'Attributes updated successfully (no files found)');
                res.end();
                return;
            }
            
            sendProgress(10, 'reprocessing', `Reprocessing ${files.length} file${files.length !== 1 ? 's' : ''}...`);
            
            // Parallel processing with controlled concurrency
            const limit = pLimit(5); // Process 5 files concurrently
            const fileStatuses = {};
            
            // Initialize file statuses
            files.forEach(file => {
                fileStatuses[file.file_name] = { status: 'pending', progress: 0, message: '' };
            });
            sendProgress(10, 'reprocessing', `Reprocessing ${files.length} files...`, '', fileStatuses);
            
            let completedFiles = 0;
            
            const reprocessPromises = files.map((file) => 
                limit(async () => {
                    try {
                        fileStatuses[file.file_name] = { status: 'processing', progress: 0, message: 'Starting...' };
                        sendProgress(
                            Math.round(10 + (completedFiles / files.length) * 85),
                            'reprocessing',
                            `Processing ${completedFiles + 1} of ${files.length}`,
                            file.file_name,
                            fileStatuses
                        );
                        
                        fileStatuses[file.file_name] = { status: 'processing', progress: 30, message: 'Downloading file...' };
                        sendProgress(
                            Math.round(10 + (completedFiles / files.length) * 85),
                            'reprocessing',
                            `Processing ${completedFiles + 1} of ${files.length}`,
                            '',
                            fileStatuses
                        );
                        
                        const tempDir = path.join(__dirname, '../temp/reprocess');
                        await fs.mkdir(tempDir, { recursive: true });
                        const tempFilePath = path.join(tempDir, `${Date.now()}_${file.file_name}`);
                        
                        await s3Interface.downloadFile(storeName, file.file_name, tempFilePath);
                        
                        fileStatuses[file.file_name] = { status: 'processing', progress: 60, message: 'Generating custom attributes...' };
                        sendProgress(
                            Math.round(10 + (completedFiles / files.length) * 85),
                            'reprocessing',
                            `Processing ${completedFiles + 1} of ${files.length}`,
                            '',
                            fileStatuses
                        );
                        
                        const { customAttributes } = await dataStoreEmbedding.processFileForDataStore(
                            tempFilePath,
                            file.file_name,
                            file.file_type,
                            customAttributesSchema,
                            null
                        );
                        
                        fileStatuses[file.file_name] = { status: 'processing', progress: 90, message: 'Updating database...' };
                        sendProgress(
                            Math.round(10 + (completedFiles / files.length) * 85),
                            'reprocessing',
                            `Processing ${completedFiles + 1} of ${files.length}`,
                            '',
                            fileStatuses
                        );
                        
                        // Get document_id from metadata
                        const documentId = await postgresDocumentMetadataInterface.getDocumentId(storeName, file.file_name);
                        if (!documentId) {
                            throw new Error(`Document metadata not found for ${file.file_name}`);
                        }
                        
                        await postgresDataStoresInterface.updateDataStoreFileCustomAttributes(
                            documentId,
                            customAttributes
                        );
                        
                        await fs.unlink(tempFilePath);
                        
                        completedFiles++;
                        fileStatuses[file.file_name] = { status: 'complete', progress: 100, message: 'Complete' };
                        sendProgress(
                            Math.round(10 + (completedFiles / files.length) * 85),
                            'reprocessing',
                            `Completed ${completedFiles} of ${files.length}`,
                            '',
                            fileStatuses
                        );
                        
                        return { success: true, fileName: file.file_name };
                        
                    } catch (fileError) {
                        console.error(`Error reprocessing file ${file.file_name}:`, fileError);
                        completedFiles++;
                        fileStatuses[file.file_name] = { status: 'error', progress: 0, message: fileError.message || 'Failed' };
                        sendProgress(
                            Math.round(10 + (completedFiles / files.length) * 85),
                            'reprocessing',
                            `Completed ${completedFiles} of ${files.length} (with errors)`,
                            '',
                            fileStatuses
                        );
                        return { success: false, fileName: file.file_name, error: fileError };
                    }
                })
            );
            
            await Promise.allSettled(reprocessPromises);
            
            sendProgress(100, 'complete', `Successfully reprocessed ${files.length} file${files.length !== 1 ? 's' : ''}`, '', fileStatuses);
            res.end();
            
        } catch (error) {
            console.error('Error in reprocessing:', error);
            sendProgress(0, 'error', error.message || 'Failed to reprocess files');
            res.end();
        }
        
    } catch (error) {
        console.error('Error updating data store attributes:', error);
        
        if (!res.headersSent) {
            if (error.message.includes('not found')) {
                return res.status(404).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Failed to update data store custom attributes' });
        }
    }
});

module.exports = router;

