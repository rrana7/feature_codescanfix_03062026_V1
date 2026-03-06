// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const moment = require('moment');
const crypto = require('crypto');
const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Import MongoDB interface for Users to lookup usernames
const miu = require('./MongoDB_Interface_Users.js');

// Load environment variables
require('dotenv').config();

// Define schema for project documents
const docSchema = new mongoose.Schema({
    name: { type: String, required: true, index: { unique: true } },
    description: { type: String, required: true },
    projectType: { type: String, required: true },
    projectName: { type: String, required: true },
    projectVersion: { type: String, required: true },
    type: { type: String, required: true },
    data: { type: Object, required: true },
    versionId: { type: String, required: false, default: null }, // Optional for backward compatibility
    createdBy: { type: String, required: false, default: 'legacy' }, // Optional for backward compatibility
    lastModifiedBy: { type: String, required: false, default: 'system' }, // Optional for backward compatibility
    lockedAt: { type: Date },
    lockedBy: { type: String },
    optionalFieldsConfig: { type: Object, required: false, default: null } // Project-specific optional fields configuration
}, { timestamps: true });


// Initialize database connections
const dbName = process.env.DB_PROJECTS_DATA;
DatabaseConnector.connectToDatabase(mongoose, dbName).then(() => {
    // Clean up any empty collections after connection
    deleteEmptyCollections();
});


/**
 * Generates a unique version ID for conflict detection.
 *
 * @returns {string} - A unique version identifier.
 */
function generateVersionId() {
    return crypto.randomUUID();
}

/**
 * Gets username from user ID, with fallback handling.
 *
 * @param {string} userId - The user ID to lookup.
 * @returns {Promise<string>} - The username or fallback value.
 */
async function getUsernameFromId(userId) {
    if (!userId || userId === 'system' || userId === 'legacy') {
        return userId;
    }
    
    try {
        const user = await miu.getUserById(userId);
        return user?.username || user?.email || userId;
    } catch (error) {
        console.warn(`Could not lookup username for user ID: ${userId}`, error);
        return userId;
    }
}

/**
 * Gets the Mongoose model associated with the target collection.
 *
 * @param {string} collectionName - The name of the collection.
 * @returns {Mongoose.Model} - The Mongoose model associated with the collection.
 */
function getModel(collectionName) {
    return mongoose.model(collectionName, docSchema, collectionName);
}

/**
 * Deletes collections with no documents from the database.
 *
 * This function retrieves all the collection names in the database, iterates over each collection,
 * and checks if the collection has any documents. If a collection has no documents, it is deleted.
 *
 * @async
 * @function deleteEmptyCollections
 * @returns {Promise<void>} A promise that resolves when the deletion of empty collections is finished.
 * @throws {Error} If an error occurs during the process.
 */
async function deleteEmptyCollections() {
    try {
        // Skip this cleanup on Azure CosmosDB if aggregation is not enabled
        const platform = process.env.STORAGE_PROVIDER || 'LOCAL';
        if (platform.toUpperCase() === 'AZURE') {
            console.log('Skipping empty collection cleanup on Azure CosmosDB (aggregation may not be enabled)');
            return;
        }

        // Get all the collection names in the database
        const collections = await mongoose.connection.db.listCollections().toArray();

        // Iterate over each collection
        for (const collection of collections) {
            const collectionName = collection.name;

            // Check if the collection has any documents
            const count = await mongoose.connection.db.collection(collectionName).countDocuments();

            if (count === 0) {
                // Delete the collection if it has no documents
                await mongoose.connection.db.collection(collectionName).drop();
                console.log(`Deleted empty project collection: ${collectionName}`);
            }
        }

        console.log('Finished deleting empty collections project');

    } catch (error) {
        // Gracefully handle errors (e.g., aggregation not enabled on CosmosDB)
        if (error.message && error.message.includes('aggregation pipeline')) {
            console.log('Empty collection cleanup skipped: aggregation not enabled');
        } else {
            console.error('Error deleting empty project collections:', error.message);
        }
    }
}

/**
 * Creates a new project collection and version document.
 *
 * @param {string} projectType - The type of project.
 * @param {string} projectName - The name of the project.
 * @param {string} projectDescription - The description of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} userId - The ID of the user creating the project.
 * @returns {Promise<void>} - A promise that resolves when the project is created.
 * @throws {Error} - Throws an error if the project creation fails.
 */
async function createProject(projectType, projectName, projectDescription, projectVersion, userId) {
    return await createDocument('Version', projectType, projectName, projectVersion, projectVersion, projectDescription, userId);
}

/**
 * Reads a project version document from the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Object>} - A promise that resolves to the project version document.
 * @throws {Error} - Throws an error if reading the project fails.
 */
async function readProject(projectName, projectVersion) {
    return await readDocument('Version', projectName, projectVersion, projectVersion);
}

/**
 * Updates a project version document in the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {Object} projectData - The updated project data object.
 * @param {string} userId - The ID of the user updating the project.
 * @returns {Promise<Object>} - A promise that resolves to the update result.
 * @throws {Error} - Throws an error if updating the project fails.
 */
async function updateProject(projectName, projectVersion, projectData, userId) {
    try {
        const Project = getModel(projectName);

        const filter = {
            type: 'Version',
            projectName,
            projectVersion,
            name: projectVersion
        };

        // Get the current document
        const currentDoc = await Project.findOne(filter);
        
        if (!currentDoc) {
            throw new Error(`Project not found: ${projectName}, version: ${projectVersion}`);
        }

        const newVersionId = generateVersionId();
        
        const update = {
            $set: {
                data: projectData,
                versionId: newVersionId,
                lastModifiedBy: userId || 'system'
            }
        };

        const result = await Project.updateOne(filter, update);

        if (result.modifiedCount === 0) {
            throw new Error('Project update failed - no documents modified');
        }

        return {
            success: true,
            versionId: newVersionId
        };

    } catch (err) {
        console.error(`Error updating project: ${projectName}, version: ${projectVersion}`);
        console.error(err, err.stack);
        throw new Error(`Error updating project: ${err.message}`);
    }
}

/**
 * Deletes existing project documents from the project collection and drops the collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Object>} - A promise that resolves to the result of deleteMany operation.
 * @throws {Error} - Throws an error if the project deletion fails.
 */
async function deleteProject(projectName, projectVersion, projectType) {
    try {
        const Project = getModel(projectName);

        const filter = {
            projectName,
            projectVersion,
            projectType: projectType.toLowerCase()
        };

        const deleteResult = await Project.deleteMany(filter);

        // Drop the project collection
        // await mongoose.connection.db.dropCollection(projectName);

        return deleteResult;

    } catch (err) {
        console.error(`Error deleting project: ${projectName}, version: ${projectVersion}`);
        console.error(err, err.stack);
        throw new Error(`Error deleting project: ${err.message}`);
    }
}

/**
 * Gets a list of project names and descriptions.
 *
 * @returns {Promise<Array>} - A promise that resolves to an array of project objects.
 * @throws {Error} - Throws an error if retrieving the project list fails.
 */
async function listProjects() {
    try {
        // Step 1: Get MongoDB db connection
        const db = mongoose.connection.db;

        // Step 2: Get list of collections
        const collections = await db.listCollections().toArray();

        const projectList = [];

        for (const collectionInfo of collections) {
            const projectName = collectionInfo.name;

            // Step 3: For each collection, find the version/description documents
            const Project = getModel(projectName);

            const filter = {
                type: 'Version',
                projectName,
                projectType: { $exists: true, $nin: [null, '', false] },
                projectVersion: { $exists: true, $nin: [null, '', false] }
            };

            const projection = {
                _id: 1,
                projectType: 1,
                projectName: 1,
                projectVersion: 1,
                description: 1,
                createdAt: 1,
                updatedAt: 1,
                optionalFieldsConfig: 1
            };

            const projects = await Project.find(filter, projection).sort({ name: 1 }).lean();

            for (const projectInfo of projects) {
                // Step 4: Add name and description to the result array
                projectList.push({
                    _id: projectInfo._id,
                    name: projectInfo.projectName,
                    type: formatProjectType(projectInfo.projectType),
                    version: projectInfo.projectVersion,
                    description: projectInfo.description,
                    createdAt: moment(projectInfo.createdAt).format('lll'),
                    updatedAt: moment(projectInfo.updatedAt).format('lll'),
                    optionalFieldsConfig: projectInfo.optionalFieldsConfig || null
                });
            }
        }

        return projectList;

    } catch (err) {
        console.error(`Error getting list of projects`);
        console.error(err, err.stack);
        throw new Error(`Error getting list of projects: ${err.message}`);
    }
}

/**
 * Creates a new data flow document in the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} name - The name of the data flow.
 * @param {string} description - The description of the data flow.
 * @param {string} userId - The ID of the user creating the data flow.
 * @returns {Promise<void>} - A promise that resolves when the data flow is created.
 * @throws {Error} - Throws an error if the data flow creation fails.
 */
async function createDataFlow(projectName, projectVersion, name, description, userId) {
    // Fetch the project type from the Version document in the DB
    const versionDoc = await readDocument('Version', projectName, projectVersion, projectVersion);
    const projectType = versionDoc.projectType;

    return await createDocument('Data Flow', projectType, projectName, projectVersion, name, description, userId);
}

/**
 * Reads a data flow document from the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} name - The name of the data flow.
 * @returns {Promise<Object>} - A promise that resolves to the data flow document.
 * @throws {Error} - Throws an error if reading the data flow fails.
 */
async function readDataFlow(projectName, projectVersion, name) {
    return await readDocument('Data Flow', projectName, projectVersion, name);
}

/**
 * Updates a data flow document in the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {Object} flow - The updated data flow object.
 * @returns {Promise<void>} - A promise that resolves when the data flow is updated.
 * @throws {Error} - Throws an error if updating the data flow fails.
 */
async function updateDataFlow(projectName, projectVersion, flow) {
    return await updateDocument('Data Flow', projectName, projectVersion, flow);
}

/**
 * Deletes a data flow document from the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} name - The name of the data flow.
 * @returns {Promise<void>} - A promise that resolves when the data flow is deleted.
 * @throws {Error} - Throws an error if deleting the data flow fails.
 */
async function deleteDataFlow(projectName, projectVersion, name) {
    return await deleteDocument('Data Flow', projectName, projectVersion, name);
}

/**
 * Lists data flows in the project collection.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Array>} - A promise that resolves to an array of data flow objects.
 * @throws {Error} - Throws an error if listing the data flows fails.
 */
async function listDataFlows(projectName, projectVersion) {
    return await listDocuments('Data Flow', projectName, projectVersion);
}

/**
 * Creates a new document in the project collection.
 *
 * @param {string} type - The type of the document.
 * @param {string} projectType - The type of the project.
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} name - The name of the document.
 * @param {string} description - The description of the document.
 * @param {string} userId - The ID of the user creating the document.
 * @returns {Promise<void>} - A promise that resolves when the document is created.
 * @throws {Error} - Throws an error if the document creation fails.
 */
async function createDocument(type, projectType, projectName, projectVersion, name, description, userId) {
    try {
        const Project = getModel(projectName);

        const filter = {
            type,
            projectType,
            projectName,
            projectVersion,
            name
        };

        const existingDoc = await Project.findOne(filter, { _id: 1 });

        if (existingDoc) {
            throw new Error(`${type} already exists for project type: ${projectType}, project: ${projectName}, version: ${projectVersion}`);
        } else {
            const newDoc = new Project({
                type,
                projectType,
                projectName,
                projectVersion,
                name,
                description,
                data: {},
                versionId: generateVersionId(),
                createdBy: userId,
                lastModifiedBy: userId
            });

            return await newDoc.save();
        }

    } catch (err) {
        console.error(`Error creating ${type} in project type: ${projectType}, project: ${projectName}, version: ${projectVersion}, name: ${name}`);
        console.error(err, err.stack);
        throw new Error(`Error creating ${type}: ${err.message}`);
    }
}

/**
 * Reads a single document from the project collection.
 *
 * @param {string} type - The type of the document.
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} name - The name of the document.
 * @returns {Promise<Object>} - A promise that resolves to the document object.
 * @throws {Error} - Throws an error if reading the document fails.
 */
async function readDocument(type, projectName, projectVersion, name) {
    try {
        const Project = getModel(projectName);

        const filter = {
            type,
            projectName,
            projectVersion,
            name
        };

        const projection = {
            _id: 1,
            projectType: 1,
            projectName: 1,
            projectVersion: 1,
            name: 1,
            description: 1,
            data: 1,
            versionId: 1,
            createdBy: 1,
            lastModifiedBy: 1,
            updatedAt: 1,
            lockedAt: 1,
            lockedBy: 1,
            optionalFieldsConfig: 1
        };

        const document = await Project.findOne(filter, projection);

        if (!document) {
            throw new Error(`${type} not found for project: ${projectName}, version: ${projectVersion}, name: ${name}`);
        }

        // Migrate legacy documents without versionId
        if (!document.versionId) {
            const migrationUpdate = {
                versionId: generateVersionId(),
                createdBy: 'legacy',
                lastModifiedBy: 'legacy'
            };
            
            await Project.findByIdAndUpdate(document._id, migrationUpdate);
            
            // Update the document object we're returning
            document.versionId = migrationUpdate.versionId;
            document.createdBy = migrationUpdate.createdBy;
            document.lastModifiedBy = migrationUpdate.lastModifiedBy;
        }

        // Resolve user IDs to usernames for display
        if (document.createdBy) {
            document.createdByUsername = await getUsernameFromId(document.createdBy);
        }
        if (document.lastModifiedBy) {
            document.lastModifiedByUsername = await getUsernameFromId(document.lastModifiedBy);
        }

        return document;

    } catch (err) {
        console.error(`Error reading ${type} for project: ${projectName}, version: ${projectVersion}, name: ${name}`);
        console.error(err, err.stack);
        throw new Error(`Error reading ${type}: ${err.message}`);
    }
}

/**
 * Updates a document in the project collection, or creates it if it doesn't exist.
 *
 * @param {string} type - The type of the document.
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {Object} document - The updated document object.
 * @returns {Promise<void>} - A promise that resolves when the document is updated.
 * @throws {Error} - Throws an error if updating the document fails.
 */
async function updateDocument(type, projectName, projectVersion, document) {
    try {
        const Project = getModel(projectName);

        const { updatedAt, name, overrideDataFlow, originalVersionId, userId } = document;

        let filter = {
            type,
            projectName,
            projectVersion,
            name: name
        };

        // First, get the current document to check for conflicts
        let currentDoc = await Project.findOne(filter);
        
        let updateDataFlow = false;
        let conflictInfo = null;

        // If document doesn't exist, create it
        if (!currentDoc) {
            // Fetch the project type from the Version document
            const versionDoc = await readDocument('Version', projectName, projectVersion, projectVersion);
            const projectType = versionDoc.projectType;
            
            const newVersionId = generateVersionId();
            const newDoc = new Project({
                type,
                projectType,
                projectName,
                projectVersion,
                name: document.name,
                description: document.description,
                data: document.data,
                versionId: newVersionId,
                createdBy: userId || 'system',
                lastModifiedBy: userId || 'system'
            });

            const createdDoc = await newDoc.save();
            return createdDoc;
        }

        // Check for conflicts by comparing version IDs
        if (!overrideDataFlow && originalVersionId) {
            // Handle documents that don't have versionId (legacy documents)
            if (!currentDoc.versionId) {
                // Legacy document - generate version ID and allow update
                updateDataFlow = true;
            } else if (currentDoc.versionId !== originalVersionId) {
                // Check if the current user is the same as the last modifier
                const lastModifiedByUserId = currentDoc.lastModifiedBy || 'Unknown';
                const currentUserId = userId || 'system';
                
                if (lastModifiedByUserId === currentUserId) {
                    // Same user - no conflict dialog needed, allow update
                    updateDataFlow = true;
                } else {
                    // Different user - conflict detected, show dialog
                    const lastModifiedByUsername = await getUsernameFromId(lastModifiedByUserId);
                    
                    conflictInfo = {
                        hasConflict: true,
                        message: `${lastModifiedByUsername} has modified this data flow since you opened it`,
                        lastModifiedAt: moment(currentDoc.updatedAt).format('lll'),
                        lastModifiedBy: lastModifiedByUsername,
                        conflictType: 'version_mismatch',
                        conflictOptions: {
                            saveAsNew: {
                                enabled: true,
                                suggestedName: `${name}_copy_${moment().format('YYYY_MM_DD_HH_mm_ss')}`,
                                description: 'Save your changes as a new data flow'
                            },
                            discardChanges: {
                                enabled: true,
                                description: 'Discard your changes and keep the existing version'
                            }
                        }
                    };
                }
            } else {
                // No conflict - version IDs match, proceed with update
                updateDataFlow = true;
            }
        } else {
            // Cases where we allow the update:
            // 1. No original version ID provided (null/undefined) - backward compatibility or first save
            // 2. Override flag set - user explicitly chose to override
            updateDataFlow = true;
        }

        if (updateDataFlow) {
            const updateFilter = {
                type,
                projectName,
                projectVersion,
                name: name,
                _id: currentDoc._id
            };

            const newVersionId = generateVersionId();
            const update = {
                description: document.description,
                data: document.data,
                versionId: newVersionId,
                lastModifiedBy: userId || 'system'
            };

            // For legacy documents without versionId, ensure they get one
            if (!currentDoc.versionId) {
                update.createdBy = userId || 'legacy';
            }

            const options = {
                new: true,
                upsert: false // Don't create if doesn't exist
            };

            const updatedDoc = await Project.findOneAndUpdate(updateFilter, update, options);
            
            if (!updatedDoc) {
                // Document was modified between our check and update - race condition
                return { 
                    updateNotAllowed: true, 
                    reason: 'race_condition',
                    message: 'Document was modified by another user during save operation'
                };
            }

            return updatedDoc;

        } else {
            // Return conflict information
            return { 
                updateNotAllowed: true, 
                reason: 'conflict_detected',
                conflictInfo: conflictInfo,
                message: conflictInfo.message || 'Data flow was modified by another user'
            };
        }

    } catch (err) {
        console.error(`Error updating ${type} in project: ${projectName}, version: ${projectVersion}, name: ${document.name}`);
        console.error(err, err.stack);
        throw new Error(`Error updating ${type}: ${err.message}`);
    }
}

/**
 * Deletes a document from the project collection.
 *
 * @param {string} type - The type of the document.
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} name - The name of the document.
 * @returns {Promise<void>} - A promise that resolves when the document is deleted.
 * @throws {Error} - Throws an error if deleting the document fails.
 */
async function deleteDocument(type, projectName, projectVersion, name) {
    try {
        const Project = getModel(projectName);

        const filter = {
            type,
            projectName,
            projectVersion,
            name
        };

        const deletedDoc = await Project.findOneAndDelete(filter);

        if (!deletedDoc) {
            throw new Error(`${type} not found for deletion in project: ${projectName}, version: ${projectVersion}, name: ${name}`);
        }

        return deletedDoc;

    } catch (err) {
        console.error(`Error deleting ${type} from project: ${projectName}, version: ${projectVersion}, name: ${name}`);
        console.error(err, err.stack);
        throw new Error(`Error deleting ${type}: ${err.message}`);
    }
}

/**
 * Lists documents from the project collection and returns a list of document names and descriptions.
 *
 * @param {string} type - The type of the documents.
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Array>} - A promise that resolves to an array of document objects.
 * @throws {Error} - Throws an error if listing the documents fails.
 */
async function listDocuments(type, projectName, projectVersion) {
    try {
        const Project = getModel(projectName);

        const filter = {
            type,
            projectName,
            projectVersion
        };

        const projection = {
            _id: 1,
            name: 1,
            description: 1,
            createdAt: 1,
            updatedAt: 1
        };

        const docsRaw = await Project.find(filter, projection).sort({ name: 1 }).lean();

        const docsFormatted = docsRaw.map((doc) => {
            doc.createdAt = moment(doc.createdAt).format('lll');
            doc.updatedAt = moment(doc.updatedAt).format('lll');
            return doc;
        });

        return docsFormatted;

    } catch (err) {
        console.error(`Error reading list of ${type}s for project: ${projectName}, version: ${projectVersion}`);
        console.error(err, err.stack);
        throw new Error(`Error reading list of ${type}s: ${err.message}`);
    }
}

/**
 * Formats the project type based on predefined rules.
 *
 * @param {string} projectType - The type of the project.
 * @returns {string} The formatted project type.
 *                   - If the type is 'rules', returns 'Rules'.
 *                   - If the type is 'etl', returns 'ETL'.
 *                   - Otherwise, returns the type in title case.
 */
function formatProjectType(projectType) {
    if (!projectType) {
        return '';
    }
    
    switch (projectType.toLowerCase()) {
        case 'rules':
            return 'Rules';
        case 'etl':
            return 'ETL';
        default:
            return projectType.charAt(0).toUpperCase() + projectType.slice(1);
    }
}
/**
 * Updates a document name and description in the project collection
 * 
 * @param {string} projectName - The name of the project collection/model to which the data belongs.
 * @param {string} id - The unique identifier of the document to be updated.
 * @param {Object} updateData - An object containing the key-value pairs to be updated in the document.
 * @returns {Promise<Object>} - A promise that resolves with the result of the update operation, usually an object containing information about the operation (e.g., number of documents modified).
 */
async function updateDetails(projectName, id, updateData) {
    const Project = getModel(projectName);

    const filter = { _id: id };

    return await Project.updateOne(filter, { $set: updateData });
}

/**
Duplicates a data flow within a specific project version by creating a new document in the database.

@param {string} projectName - The name of the project collection/model to which the data flow belongs.
@param {string} projectVersion - The version of the project where the data flow is stored.
@param {string} dataFlowName - The name of the data flow to duplicate.
@param {string} newDataFlowName - The new name for the duplicated data flow.
@param {string} userId - The ID of the user performing the duplication.
@returns {Promise} - A promise that resolves with the new document created in the database, representing the duplicated data flow. 
*/
async function duplicateDataFlow(projectName, projectVersion, dataFlowName, newDataFlowName, userId) {
    const Project = getModel(projectName);

    const filter = {
        name: dataFlowName
    }
    const projection = {
        _id: 0,
        name: 1,
        description: 1,
        projectType: 1,
        projectName: 1,
        projectVersion: 1,
        type: 1,
        data: 1
    }

    let originalDataflow = await Project.findOne(filter, projection).lean();

    originalDataflow.name = newDataFlowName;
    originalDataflow.versionId = generateVersionId();
    originalDataflow.createdBy = userId;
    originalDataflow.lastModifiedBy = userId;

    const newDoc = new Project(originalDataflow);
    return await newDoc.save();
}

async function lockDataflow(projectName, dataFlowName, lockedByUser, lock) {
    const Project = getModel(projectName);

    const filter = {
        name: dataFlowName
    }
    let updateData;
    if(lock) {
        updateData  = {
            lockedAt: new Date(),
            lockedBy: lockedByUser
        }
    } else {
        updateData  = {
            lockedAt: null,
            lockedBy: ''
        }
    }
    const options = {
        new: true,
        upsert: true
    };
    const result = await Project.findOneAndUpdate(filter, updateData, options);
    return result;
}

/**
 * Finds a data flow document by its API endpoint suffix across all projects.
 * Searches for data flows where data.apiSettings.enabled is true and 
 * data.apiSettings.endpointSuffix matches the provided endpoint name.
 *
 * @param {string} endpointName - The API endpoint suffix to search for.
 * @returns {Promise<Object|null>} - The matching data flow document, or null if not found.
 */
async function findDataFlowByApiEndpoint(endpointName) {
    try {
        // Search across all collections (each collection = one project)
        const collections = await mongoose.connection.db.listCollections().toArray();
        
        for (const collInfo of collections) {
            const Project = getModel(collInfo.name);
            const doc = await Project.findOne({
                type: 'Data Flow',
                'data.apiSettings.enabled': true,
                'data.apiSettings.endpointSuffix': endpointName
            });
            
            if (doc) {
                return doc;
            }
        }
        
        return null;
    } catch (err) {
        console.error(`Error finding data flow by API endpoint: ${endpointName}`);
        console.error(err, err.stack);
        throw new Error(`Error finding data flow by API endpoint: ${err.message}`);
    }
}

module.exports = {
    createProject,
    readProject,
    updateProject,
    deleteProject,
    listProjects,
    createDataFlow,
    readDataFlow,
    updateDataFlow,
    deleteDataFlow,
    listDataFlows,
    updateDetails,
    duplicateDataFlow,
    lockDataflow,
    findDataFlowByApiEndpoint
};