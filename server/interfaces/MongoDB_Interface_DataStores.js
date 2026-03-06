// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Load environment variables
require('dotenv').config();

// Define schema for data store documents
const dataStoreSchema = new mongoose.Schema({
    storeName: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '', maxlength: 1000 },
    customAttributesSchema: { type: Array, default: [] },
    authorizedProjects: [{
        projectName: { type: String, required: true },
        projectVersion: { type: String, required: true },
        addedAt: { type: String, required: true },
        addedBy: { type: String, default: 'system' }
    }],
    files: [{
        fileName: { type: String, required: true },
        createdAt: { type: String, required: true }
    }],
    fileCount: { type: Number, default: 0 },
    createdAt: { type: String, required: true },
    createdBy: { type: String, default: 'system' },
    lastUpdated: { type: String, required: true }
}, { timestamps: true });

// Initialize database connection
const dbName = process.env.DB_DATASTORE_DATA || 'klcDataStores';
DatabaseConnector.connectToDatabase(mongoose, dbName);

/**
 * Gets the Mongoose model for data stores collection.
 *
 * @returns {Mongoose.Model} - The Mongoose model for data stores.
 */
function getModel() {
    return mongoose.model('DataStore', dataStoreSchema, 'dataStores');
}

/**
 * Create a new data store.
 * @param {string} storeName - Unique name of the data store
 * @param {string} description - Description of the store
 * @param {Array} customAttributesSchema - Schema defining custom attributes for files
 * @param {string} projectName - Initial project with access
 * @param {string} projectVersion - Initial project version with access
 * @param {string} userId - User ID creating the store
 * @returns {Promise<Object>} Created data store document
 * @throws {Error} If store already exists
 */
async function createDataStore(storeName, description = '', customAttributesSchema = [], projectName, projectVersion, userId = 'system') {
    try {
        const DataStore = getModel();
        
        // Check if store already exists
        const existingStore = await DataStore.findOne({ storeName });
        if (existingStore) {
            throw new Error(`Data store already exists: ${storeName}`);
        }
        
        // Create new store document
        const newStore = new DataStore({
            storeName,
            description: description || `Data store: ${storeName}`,
            customAttributesSchema: customAttributesSchema || [],
            authorizedProjects: [
                {
                    projectName,
                    projectVersion,
                    addedAt: new Date().toISOString(),
                    addedBy: userId
                }
            ],
            fileCount: 0,
            createdAt: new Date().toISOString(),
            createdBy: userId,
            lastUpdated: new Date().toISOString()
        });
        
        const result = await newStore.save();
        
        console.log(`Data store created: ${storeName} with initial access for ${projectName} v${projectVersion}`);
        return result;
        
    } catch (error) {
        console.error(`Error creating data store ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Get a specific data store by name.
 * @param {string} storeName - Name of the data store
 * @returns {Promise<Object|null>} Data store object or null if not found
 */
async function getDataStore(storeName) {
    try {
        const DataStore = getModel();
        return await DataStore.findOne({ storeName }).lean();
    } catch (error) {
        console.error(`Error getting data store ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Get all data stores (optionally filtered by project access).
 * @param {string} projectName - Optional: filter by project access
 * @param {string} projectVersion - Optional: filter by project version
 * @returns {Promise<Array>} Array of data store objects
 */
async function getAllDataStores(projectName = null, projectVersion = null) {
    try {
        const DataStore = getModel();
        
        let query = {};
        
        // If project specified, filter by authorized projects
        if (projectName && projectVersion) {
            query = {
                'authorizedProjects': {
                    $elemMatch: {
                        projectName,
                        projectVersion
                    }
                }
            };
        }
        
        const stores = await DataStore.find(query).lean();
        return stores;
        
    } catch (error) {
        console.error('Error getting all data stores:', error.message);
        throw error;
    }
}

/**
 * Check if a project has access to a data store.
 * @param {string} storeName - Name of the data store
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @returns {Promise<boolean>} True if project has access
 */
async function hasProjectAccess(storeName, projectName, projectVersion) {
    try {
        const DataStore = getModel();
        
        const store = await DataStore.findOne({
            storeName,
            'authorizedProjects': {
                $elemMatch: {
                    projectName,
                    projectVersion
                }
            }
        });
        
        return store !== null;
        
    } catch (error) {
        console.error(`Error checking access for ${projectName} v${projectVersion} to ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Add project access to a data store.
 * @param {string} storeName - Name of the data store
 * @param {string} projectName - Project name to add
 * @param {string} projectVersion - Project version to add
 * @param {string} userId - User ID adding the access
 * @returns {Promise<Object>} Updated data store document
 * @throws {Error} If store not found or project already has access
 */
async function addProjectAccess(storeName, projectName, projectVersion, userId = 'system') {
    try {
        const DataStore = getModel();
        
        // Check if project already has access
        const hasAccess = await hasProjectAccess(storeName, projectName, projectVersion);
        if (hasAccess) {
            throw new Error(`Project ${projectName} v${projectVersion} already has access to ${storeName}`);
        }
        
        // Add project to authorized list
        const result = await DataStore.findOneAndUpdate(
            { storeName },
            {
                $push: {
                    authorizedProjects: {
                        projectName,
                        projectVersion,
                        addedAt: new Date().toISOString(),
                        addedBy: userId
                    }
                },
                $set: {
                    lastUpdated: new Date().toISOString()
                }
            },
            { new: true }
        );
        
        if (!result) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        console.log(`Added access for ${projectName} v${projectVersion} to ${storeName}`);
        return result;
        
    } catch (error) {
        console.error(`Error adding project access to ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Remove project access from a data store.
 * @param {string} storeName - Name of the data store
 * @param {string} projectName - Project name to remove
 * @param {string} projectVersion - Project version to remove
 * @returns {Promise<Object>} Updated data store document or null if was last project (store deleted)
 * @throws {Error} If store not found or project doesn't have access
 */
async function removeProjectAccess(storeName, projectName, projectVersion) {
    try {
        const DataStore = getModel();
        
        // Get current store
        const store = await getDataStore(storeName);
        if (!store) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        // Check if project has access
        const hasAccess = await hasProjectAccess(storeName, projectName, projectVersion);
        if (!hasAccess) {
            throw new Error(`Project ${projectName} v${projectVersion} does not have access to ${storeName}`);
        }
        
        // Check if this is the last authorized project
        if (store.authorizedProjects.length === 1) {
            // Delete the entire data store
            await DataStore.deleteOne({ storeName });
            console.log(`Deleted data store ${storeName} (last project removed)`);
            return null;
        }
        
        // Remove project from authorized list
        const result = await DataStore.findOneAndUpdate(
            { storeName },
            {
                $pull: {
                    authorizedProjects: {
                        projectName,
                        projectVersion
                    }
                },
                $set: {
                    lastUpdated: new Date().toISOString()
                }
            },
            { new: true }
        );
        
        console.log(`Removed access for ${projectName} v${projectVersion} from ${storeName}`);
        return result;
        
    } catch (error) {
        console.error(`Error removing project access from ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Update file count for a data store.
 * @param {string} storeName - Name of the data store
 * @param {number} increment - Amount to increment (can be negative for decrement)
 * @returns {Promise<Object>} Updated data store document
 * @throws {Error} If store not found
 */
async function updateFileCount(storeName, increment = 1) {
    try {
        const DataStore = getModel();
        
        const result = await DataStore.findOneAndUpdate(
            { storeName },
            {
                $inc: { fileCount: increment },
                $set: { lastUpdated: new Date().toISOString() }
            },
            { new: true }
        );
        
        if (!result) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        console.log(`Updated file count for ${storeName}: ${increment > 0 ? '+' : ''}${increment}`);
        return result;
        
    } catch (error) {
        console.error(`Error updating file count for ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Delete a data store completely (removes from MongoDB and should trigger PostgreSQL cleanup).
 * @param {string} storeName - Name of the data store
 * @returns {Promise<Object>} Deleted data store document
 * @throws {Error} If store not found
 */
async function deleteDataStore(storeName) {
    try {
        const DataStore = getModel();
        
        // Get the store before deleting
        const store = await getDataStore(storeName);
        if (!store) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        // Delete the store
        await DataStore.deleteOne({ storeName });
        
        console.log(`Deleted data store: ${storeName}`);
        return store;
        
    } catch (error) {
        console.error(`Error deleting data store ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Import data stores to multiple projects (batch add project access).
 * @param {Array} imports - Array of import operations
 * Structure: [{
 *   storeName: string,
 *   targetProjects: [{projectName, projectVersion}]
 * }]
 * @param {string} userId - User ID performing the import
 * @returns {Promise<Object>} Results with success/failure counts
 */
async function importDataStoresToProjects(imports, userId = 'system') {
    try {
        const results = [];
        
        for (const importOp of imports) {
            const { storeName, targetProjects } = importOp;
            
            // Validate input
            if (!storeName) {
                console.warn('Import operation missing storeName, skipping');
                continue;
            }
            
            if (!targetProjects || !Array.isArray(targetProjects) || targetProjects.length === 0) {
                console.warn(`Import operation for ${storeName} has no target projects, skipping`);
                continue;
            }
            
            const opResult = {
                storeName,
                successful: [],
                failed: [],
                totalProcessed: targetProjects.length
            };
            
            for (const target of targetProjects) {
                try {
                    await addProjectAccess(
                        storeName,
                        target.projectName,
                        target.projectVersion,
                        userId
                    );
                    opResult.successful.push({
                        projectName: target.projectName,
                        projectVersion: target.projectVersion
                    });
                } catch (error) {
                    opResult.failed.push({
                        projectName: target.projectName,
                        projectVersion: target.projectVersion,
                        error: error.message
                    });
                }
            }
            
            results.push(opResult);
        }
        
        // Calculate summary
        const summary = {
            totalStores: imports.length,
            totalImports: results.reduce((sum, r) => sum + r.totalProcessed, 0),
            successfulImports: results.reduce((sum, r) => sum + r.successful.length, 0),
            failedImports: results.reduce((sum, r) => sum + r.failed.length, 0)
        };
        
        return { results, summary };
        
    } catch (error) {
        console.error('Error importing data stores:', error.message);
        throw error;
    }
}

/**
 * Update data store custom attributes schema.
 * @param {string} storeName - Name of the data store
 * @param {Array} customAttributesSchema - New custom attributes schema
 * @returns {Promise<Object>} Updated data store document
 * @throws {Error} If store not found
 */
async function updateDataStoreAttributes(storeName, customAttributesSchema) {
    try {
        const DataStore = getModel();
        
        const result = await DataStore.findOneAndUpdate(
            { storeName },
            {
                $set: {
                    customAttributesSchema: customAttributesSchema || [],
                    lastUpdated: new Date().toISOString()
                }
            },
            { new: true }
        );
        
        if (!result) {
            throw new Error(`Data store ${storeName} not found`);
        }
        
        console.log(`Data store custom attributes updated: ${storeName}`);
        return result;
        
    } catch (error) {
        console.error(`Error updating data store attributes ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Update data store description.
 * @param {string} storeName - Name of the data store
 * @param {string} description - New description
 * @returns {Promise<Object>} Updated data store document
 * @throws {Error} If store not found
 */
async function updateDataStoreDescription(storeName, description) {
    try {
        const DataStore = getModel();
        
        const result = await DataStore.findOneAndUpdate(
            { storeName },
            {
                $set: {
                    description,
                    lastUpdated: new Date().toISOString()
                }
            },
            { new: true }
        );
        
        if (!result) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        console.log(`Updated data store ${storeName}`);
        return result;
        
    } catch (error) {
        console.error(`Error updating data store ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Add a file to a data store.
 * @param {string} storeName - Data store name
 * @param {Object} fileData - File data object
 * @returns {Promise<Object>} Updated data store
 * @throws {Error} If store not found or file already exists
 */
async function addFile(storeName, fileData) {
    try {
        const DataStore = getModel();
        
        const store = await DataStore.findOne({ storeName });
        
        if (!store) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        // Check if file already exists
        const existingFile = store.files.find(f => f.fileName === fileData.fileName);
        if (existingFile) {
            throw new Error(`File already exists in store: ${fileData.fileName}`);
        }
        
        // Add file to array (only fileName and createdAt)
        store.files.push({
            fileName: fileData.fileName,
            createdAt: fileData.createdAt || new Date().toISOString()
        });
        
        store.fileCount = store.files.length;
        store.lastUpdated = new Date().toISOString();
        
        await store.save();
        
        console.log(`Added file ${fileData.fileName} to store ${storeName}`);
        return store;
        
    } catch (error) {
        console.error(`Error adding file to ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Get a file from a data store.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @returns {Promise<Object|null>} File object or null
 */
async function getFile(storeName, fileName) {
    try {
        const DataStore = getModel();
        
        const store = await DataStore.findOne({ storeName });
        
        if (!store) {
            return null;
        }
        
        return store.files.find(f => f.fileName === fileName) || null;
        
    } catch (error) {
        console.error(`Error getting file from ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Get all files from a data store.
 * @param {string} storeName - Data store name
 * @returns {Promise<Array>} Array of file objects
 */
async function listFiles(storeName) {
    try {
        const DataStore = getModel();
        
        const store = await DataStore.findOne({ storeName });
        
        if (!store) {
            return [];
        }
        
        return store.files || [];
        
    } catch (error) {
        console.error(`Error listing files from ${storeName}:`, error.message);
        throw error;
    }
}

/**
 * Delete a file from a data store.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @returns {Promise<Object>} Updated data store
 * @throws {Error} If store or file not found
 */
async function deleteFile(storeName, fileName) {
    try {
        const DataStore = getModel();
        
        const store = await DataStore.findOne({ storeName });
        
        if (!store) {
            throw new Error(`Data store not found: ${storeName}`);
        }
        
        const fileIndex = store.files.findIndex(f => f.fileName === fileName);
        
        if (fileIndex === -1) {
            throw new Error(`File not found: ${fileName}`);
        }
        
        store.files.splice(fileIndex, 1);
        store.fileCount = store.files.length;
        store.lastUpdated = new Date().toISOString();
        
        await store.save();
        
        console.log(`Deleted file ${fileName} from store ${storeName}`);
        return store;
        
    } catch (error) {
        console.error(`Error deleting file:`, error.message);
        throw error;
    }
}

module.exports = {
    createDataStore,
    getDataStore,
    getAllDataStores,
    hasProjectAccess,
    addProjectAccess,
    removeProjectAccess,
    updateFileCount,
    deleteDataStore,
    importDataStoresToProjects,
    updateDataStoreDescription,
    updateDataStoreAttributes,
    addFile,
    getFile,
    listFiles,
    deleteFile
};
