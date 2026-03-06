// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const moment = require('moment');
const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const crypto = require('crypto');
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Load environment variables
require('dotenv').config(); 

// Job retention periods (in milliseconds)
const COMPLETED_JOB_RETENTION_MS = 5 * 60 * 1000; // 5 minutes for completed jobs
const FAILED_JOB_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days for failed jobs

// Define schema for documentation jobs (tracks async generation progress)
const jobSchema = new mongoose.Schema({
    jobId: { type: String, required: true, unique: true },
    projectName: { type: String, required: true },
    projectVersion: { type: String, required: true },
    status: { type: String, required: true, enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    startedAt: { type: Date },
    completedAt: { type: Date },
    error: { type: String },
    totalDataFlows: { type: Number, default: 0 },
    processedDataFlows: { type: Number, default: 0 }
}, { timestamps: true });

// Create indexes
jobSchema.index({ projectName: 1, projectVersion: 1, createdAt: -1 });
// jobSchema.index({ jobId: 1 }, { unique: true });

// Define schema for user stories jobs (tracks async user stories generation progress)
const userStoriesJobSchema = new mongoose.Schema({
    jobId: { type: String, required: true, unique: true },
    projectName: { type: String, required: true },
    projectVersion: { type: String, required: true },
    status: { type: String, required: true, enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    startedAt: { type: Date },
    completedAt: { type: Date },
    error: { type: String },
    totalDataFlows: { type: Number, default: 0 },
    processedDataFlows: { type: Number, default: 0 }
}, { timestamps: true });

// Create indexes for user stories jobs
userStoriesJobSchema.index({ projectName: 1, projectVersion: 1, createdAt: -1 });
// userStoriesJobSchema.index({ jobId: 1 }, { unique: true });

// Define schema for lineage jobs (tracks async lineage generation progress)
const lineageJobSchema = new mongoose.Schema({
    jobId: { type: String, required: true, unique: true },
    projectName: { type: String, required: true },
    projectVersion: { type: String, required: true },
    status: { type: String, required: true, enum: ['pending', 'running', 'completed', 'failed'], default: 'pending' },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    startedAt: { type: Date },
    completedAt: { type: Date },
    error: { type: String },
    totalDataFlows: { type: Number, default: 0 },
    processedDataFlows: { type: Number, default: 0 }
}, { timestamps: true });

// Create indexes for lineage jobs
lineageJobSchema.index({ projectName: 1, projectVersion: 1, createdAt: -1 });
// lineageJobSchema.index({ jobId: 1 }, { unique: true });

// Define schema for project documentation (the final output)
const docSchema = new mongoose.Schema({
    projectName: { type: String, required: true },
    projectVersion: { type: String, required: true },
    projectType: { type: String, required: true },
    projectSummary: { type: String },
    keyObservations: { type: String },
    dataFlowDocumentation: { type: Array, default: [] }, // Array of {flowName, flowDescription, nodes: [...]}
    documentationPdfFileName: { type: String },
    lastGenerated: { type: Date, default: Date.now },
    userStories: { type: Object }, // Contains features array with user stories
    userStoriesPdfFileName: { type: String },
    lastUserStoriesGenerated: { type: Date },
    lineage: { type: Array, default: [] }, // Array of {flowName, mermaidDiagram, summary}
    lastLineageGenerated: { type: Date }
}, { timestamps: true });

// Create compound index for unique identification
docSchema.index({ projectName: 1, projectVersion: 1 }, { unique: true });

// Stores Mongoose model instances
let DocumentationJob;
let UserStoriesJob;
let LineageJob;
let ProjectDocumentation;
let isConnected = false;
let connectionPromise = null;

// Initialize database connections
const dbName = process.env.DB_DOCUMENTATION_DATA || 'documentation';

/**
 * Ensures database connection is established and models are initialized.
 * Uses centralized DatabaseConnector for platform-agnostic connection.
 *
 * @param {string} dbName - The name of the MongoDB database to connect to.
 * @returns {Promise<void>} - A promise that resolves when the connection is successfully established.
 */
async function connectToDatabase(dbName) {
    if (isConnected) {
        return;
    }
    
    if (connectionPromise) {
        return connectionPromise;
    }
    
    connectionPromise = (async () => {
        try {
            await DatabaseConnector.connectToDatabase(mongoose, dbName);

            DocumentationJob = mongoose.model('DocumentationJob', jobSchema, 'documentation_jobs');
            UserStoriesJob = mongoose.model('UserStoriesJob', userStoriesJobSchema, 'user_stories_jobs');
            LineageJob = mongoose.model('LineageJob', lineageJobSchema, 'lineage_jobs');
            ProjectDocumentation = mongoose.model('ProjectDocumentation', docSchema, 'project_documentation');

            isConnected = true;
            console.log(`Successfully connected to MongoDB database for Documentation - ${dbName}`);

        } catch (err) {
            console.error(`Error connecting to MongoDB database for Documentation - ${dbName}`);
            console.error(err, err.stack);
            throw err;
        }
    })();
    
    return connectionPromise;
}

/**
 * Cleans up old completed and failed jobs for a specific project.
 * Deletes completed jobs older than 5 minutes and failed jobs older than 7 days.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} jobType - Type of job ('documentation', 'userStories', or 'lineage').
 * @returns {Promise<Object>} - Returns count of deleted jobs.
 */
async function cleanupOldJobs(projectName, projectVersion, jobType = 'documentation') {
    await connectToDatabase(dbName);
    
    try {
        const now = new Date();
        const completedThreshold = new Date(now - COMPLETED_JOB_RETENTION_MS);
        const failedThreshold = new Date(now - FAILED_JOB_RETENTION_MS);
        
        const JobModel = jobType === 'userStories' ? UserStoriesJob : 
                        jobType === 'lineage' ? LineageJob : 
                        DocumentationJob;
        
        // Delete old completed jobs (older than 5 minutes)
        const completedResult = await JobModel.deleteMany({
            projectName,
            projectVersion,
            status: 'completed',
            completedAt: { $lt: completedThreshold }
        });
        
        // Delete old failed jobs (older than 7 days)
        const failedResult = await JobModel.deleteMany({
            projectName,
            projectVersion,
            status: 'failed',
            completedAt: { $lt: failedThreshold }
        });
        
        const totalDeleted = completedResult.deletedCount + failedResult.deletedCount;
        
        if (totalDeleted > 0) {
            console.log(`Cleaned up ${totalDeleted} old ${jobType} jobs for ${projectName}/${projectVersion} (${completedResult.deletedCount} completed, ${failedResult.deletedCount} failed)`);
        }
        
        return {
            deletedCompleted: completedResult.deletedCount,
            deletedFailed: failedResult.deletedCount,
            totalDeleted
        };
        
    } catch (err) {
        console.error(`Error cleaning up old ${jobType} jobs for ${projectName}/${projectVersion}:`, err.message);
        // Don't throw - cleanup failures shouldn't break the main operation
        return { deletedCompleted: 0, deletedFailed: 0, totalDeleted: 0 };
    }
}

/**
 * Creates a new documentation generation job.
 * Cancels any previous pending/running jobs for the same project.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {number} totalDataFlows - Total number of dataflows in the project.
 * @returns {Promise<Object>} - Returns the created job with jobId.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function createDocumentationJob(projectName, projectVersion, totalDataFlows = 0) {
    await connectToDatabase(dbName);
    
    try {
        // Clean up old completed/failed jobs before creating new one
        await cleanupOldJobs(projectName, projectVersion, 'documentation');
        
        // Cancel any previous pending/running jobs for this project
        await DocumentationJob.updateMany(
            {
                projectName,
                projectVersion,
                status: { $in: ['pending', 'running'] }
            },
            {
                status: 'failed',
                error: 'Cancelled by new documentation generation request',
                completedAt: new Date()
            }
        );

        // Create new job with UUID
        const jobId = crypto.randomUUID();
        
        const job = await DocumentationJob.create({
            jobId,
            projectName,
            projectVersion,
            status: 'pending',
            progress: 0,
            totalDataFlows,
            processedDataFlows: 0
        });

        console.log(`Documentation job created: ${jobId} for ${projectName}/${projectVersion}`);
        
        return job;

    } catch (err) {
        console.error(`Error creating documentation job for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error creating documentation job: ${err.message}`);
    }
}

/**
 * Updates the status and progress of a documentation job.
 * 
 * @param {string} jobId - The UUID of the job.
 * @param {Object} updates - Object containing fields to update (status, progress, error, etc.)
 * @returns {Promise<Object>} - Returns the updated job.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function updateJobStatus(jobId, updates) {
    await connectToDatabase(dbName);
    
    try {
        const updateData = { ...updates };
        
        // Auto-set timestamps based on status
        if (updates.status === 'running' && !updates.startedAt) {
            updateData.startedAt = new Date();
        }
        if ((updates.status === 'completed' || updates.status === 'failed') && !updates.completedAt) {
            updateData.completedAt = new Date();
        }

        const job = await DocumentationJob.findOneAndUpdate(
            { jobId },
            updateData,
            { new: true }
        );

        if (!job) {
            throw new Error(`Job not found: ${jobId}`);
        }

        // Schedule automatic deletion for completed/failed jobs
        if (job.status === 'completed') {
            setTimeout(async () => {
                try {
                    await DocumentationJob.deleteOne({ jobId });
                    console.log(`Auto-deleted completed documentation job: ${jobId}`);
                } catch (err) {
                    console.error(`Error auto-deleting job ${jobId}:`, err.message);
                }
            }, COMPLETED_JOB_RETENTION_MS);
        } else if (job.status === 'failed') {
            setTimeout(async () => {
                try {
                    await DocumentationJob.deleteOne({ jobId });
                    console.log(`Auto-deleted failed documentation job: ${jobId}`);
                } catch (err) {
                    console.error(`Error auto-deleting job ${jobId}:`, err.message);
                }
            }, FAILED_JOB_RETENTION_MS);
        }

        return job;

    } catch (err) {
        console.error(`Error updating job ${jobId}:`, err.message);
        throw new Error(`Error updating job status: ${err.message}`);
    }
}

/**
 * Gets the status of a documentation job.
 * 
 * @param {string} jobId - The UUID of the job.
 * @returns {Promise<Object|null>} - Returns the job or null if not found.
 * @throws {Error} - Throws an error if the query fails.
 */
async function getJobStatus(jobId) {
    await connectToDatabase(dbName);
    
    try {
        const job = await DocumentationJob.findOne({ jobId }).lean();

        if (!job) {
            console.log(`Job not found: ${jobId}`);
            return null;
        }

        return job;

    } catch (err) {
        console.error(`Error getting job status for ${jobId}:`, err.message);
        throw new Error(`Error getting job status: ${err.message}`);
    }
}

/**
 * Saves project-level documentation to the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {Object} documentationData - The documentation data object containing:
 *   - projectType: Type of the project
 *   - projectSummary: AI-generated project overview
 *   - keyObservations: AI-generated key observations (bullet points)
 *   - dataFlowDocumentation: Array of dataflow docs
 *   - documentationPdfFileName: Name of generated PDF file
 * @returns {Promise<Object>} - Returns the saved/updated document.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function saveProjectDocumentation(projectName, projectVersion, documentationData) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };

        const docData = {
            projectName,
            projectVersion,
            projectType: documentationData.projectType,
            projectSummary: documentationData.projectSummary,
            keyObservations: documentationData.keyObservations,
            dataFlowDocumentation: documentationData.dataFlowDocumentation || [],
            documentationPdfFileName: documentationData.documentationPdfFileName,
            lastGenerated: new Date()
        };

        const options = {
            upsert: true,
            new: true,
            runValidators: true
        };

        const savedDoc = await ProjectDocumentation.findOneAndUpdate(filter, docData, options);
        
        console.log(`Project documentation saved successfully for ${projectName}/${projectVersion}`);
        
        return savedDoc;

    } catch (err) {
        console.error(`Error saving project documentation for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error saving project documentation: ${err.message}`);
    }
}

/**
 * Reads project documentation from the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Object|null>} - Returns the found document or null if not found.
 * @throws {Error} - Throws an error if the query fails.
 */
async function readProjectDocumentation(projectName, projectVersion) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };
        const document = await ProjectDocumentation.findOne(filter).lean();

        if (!document) {
            console.log(`No project documentation found for ${projectName}/${projectVersion}`);
            return null;
        }

        return document;

    } catch (err) {
        console.error(`Error reading project documentation for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error reading project documentation: ${err.message}`);
    }
}

/**
 * Deletes project documentation from the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Object|null>} - Returns the deleted document or null if not found.
 * @throws {Error} - Throws an error if the deletion fails.
 */
async function deleteProjectDocumentation(projectName, projectVersion) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };
        const deletedDoc = await ProjectDocumentation.findOneAndDelete(filter);

        if (!deletedDoc) {
            console.log(`No project documentation found to delete for ${projectName}/${projectVersion}`);
            return null;
        }

        console.log(`Project documentation deleted successfully for ${projectName}/${projectVersion}`);
        
        return deletedDoc;

    } catch (err) {
        console.error(`Error deleting project documentation for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error deleting project documentation: ${err.message}`);
    }
}

/**
 * Lists recent documentation jobs for a project.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {number} limit - Maximum number of jobs to return (default: 10).
 * @returns {Promise<Array>} - Returns an array of job documents.
 * @throws {Error} - Throws an error if the query fails.
 */
async function listDocumentationJobs(projectName, projectVersion, limit = 10) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };

        const jobs = await DocumentationJob.find(filter)
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        // Format dates
        const formattedJobs = jobs.map(job => ({
            ...job,
            createdAt: moment(job.createdAt).format('lll'),
            startedAt: job.startedAt ? moment(job.startedAt).format('lll') : null,
            completedAt: job.completedAt ? moment(job.completedAt).format('lll') : null,
            updatedAt: moment(job.updatedAt).format('lll')
        }));

        return formattedJobs;

    } catch (err) {
        console.error(`Error listing documentation jobs for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error listing documentation jobs: ${err.message}`);
    }
}

/**
 * Creates a new user stories generation job.
 * Cancels any previous pending/running jobs for the same project.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {number} totalDataFlows - Total number of dataflows in the project.
 * @returns {Promise<Object>} - Returns the created job with jobId.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function createUserStoriesJob(projectName, projectVersion, totalDataFlows = 0) {
    await connectToDatabase(dbName);
    
    try {
        // Clean up old completed/failed jobs before creating new one
        await cleanupOldJobs(projectName, projectVersion, 'userStories');
        
        // Cancel any previous pending/running jobs for this project
        await UserStoriesJob.updateMany(
            {
                projectName,
                projectVersion,
                status: { $in: ['pending', 'running'] }
            },
            {
                status: 'failed',
                error: 'Cancelled by new user stories generation request',
                completedAt: new Date()
            }
        );

        // Create new job with UUID
        const jobId = crypto.randomUUID();
        
        const job = await UserStoriesJob.create({
            jobId,
            projectName,
            projectVersion,
            status: 'pending',
            progress: 0,
            totalDataFlows,
            processedDataFlows: 0
        });

        console.log(`User stories job created: ${jobId} for ${projectName}/${projectVersion}`);
        
        return job;

    } catch (err) {
        console.error(`Error creating user stories job for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error creating user stories job: ${err.message}`);
    }
}

/**
 * Updates the status and progress of a user stories job.
 * 
 * @param {string} jobId - The UUID of the job.
 * @param {Object} updates - Object containing fields to update (status, progress, error, etc.)
 * @returns {Promise<Object>} - Returns the updated job.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function updateUserStoriesJobStatus(jobId, updates) {
    await connectToDatabase(dbName);
    
    try {
        const updateData = { ...updates };
        
        // Auto-set timestamps based on status
        if (updates.status === 'running' && !updates.startedAt) {
            updateData.startedAt = new Date();
        }
        if ((updates.status === 'completed' || updates.status === 'failed') && !updates.completedAt) {
            updateData.completedAt = new Date();
        }

        const job = await UserStoriesJob.findOneAndUpdate(
            { jobId },
            updateData,
            { new: true }
        );

        if (!job) {
            throw new Error(`User stories job not found: ${jobId}`);
        }

        // Schedule automatic deletion for completed/failed jobs
        if (job.status === 'completed') {
            setTimeout(async () => {
                try {
                    await UserStoriesJob.deleteOne({ jobId });
                    console.log(`Auto-deleted completed user stories job: ${jobId}`);
                } catch (err) {
                    console.error(`Error auto-deleting job ${jobId}:`, err.message);
                }
            }, COMPLETED_JOB_RETENTION_MS);
        } else if (job.status === 'failed') {
            setTimeout(async () => {
                try {
                    await UserStoriesJob.deleteOne({ jobId });
                    console.log(`Auto-deleted failed user stories job: ${jobId}`);
                } catch (err) {
                    console.error(`Error auto-deleting job ${jobId}:`, err.message);
                }
            }, FAILED_JOB_RETENTION_MS);
        }

        return job;

    } catch (err) {
        console.error(`Error updating user stories job ${jobId}:`, err.message);
        throw new Error(`Error updating user stories job status: ${err.message}`);
    }
}

/**
 * Gets the status of a user stories job.
 * 
 * @param {string} jobId - The UUID of the job.
 * @returns {Promise<Object|null>} - Returns the job or null if not found.
 * @throws {Error} - Throws an error if the query fails.
 */
async function getUserStoriesJobStatus(jobId) {
    await connectToDatabase(dbName);
    
    try {
        const job = await UserStoriesJob.findOne({ jobId }).lean();

        if (!job) {
            console.log(`User stories job not found: ${jobId}`);
            return null;
        }

        return job;

    } catch (err) {
        console.error(`Error getting user stories job status for ${jobId}:`, err.message);
        throw new Error(`Error getting user stories job status: ${err.message}`);
    }
}

/**
 * Saves user stories to the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {Object} userStoriesData - The user stories data object containing:
 *   - projectType: Type of the project
 *   - dataFlows: Array of data flows with features and user stories
 *   - userStoriesPdfFileName: Name of generated PDF file
 * @returns {Promise<Object>} - Returns the saved/updated document.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function saveUserStories(projectName, projectVersion, userStoriesData) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };

        const updateData = {
            userStories: {
                projectType: userStoriesData.projectType,
                dataFlows: userStoriesData.dataFlows || []
            },
            userStoriesPdfFileName: userStoriesData.userStoriesPdfFileName,
            lastUserStoriesGenerated: new Date()
        };

        // Only set projectType if document doesn't exist
        const options = {
            upsert: true,
            new: true,
            runValidators: true,
            setDefaultsOnInsert: true
        };

        // Use $setOnInsert for fields that should only be set on creation
        const update = {
            $set: updateData,
            $setOnInsert: {
                projectName,
                projectVersion,
                projectType: userStoriesData.projectType
            }
        };

        const savedDoc = await ProjectDocumentation.findOneAndUpdate(filter, update, options);
        
        console.log(`User stories saved successfully for ${projectName}/${projectVersion}`);
        
        return savedDoc;

    } catch (err) {
        console.error(`Error saving user stories for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error saving user stories: ${err.message}`);
    }
}

/**
 * Reads user stories from the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Object|null>} - Returns user stories data or null if not found.
 * @throws {Error} - Throws an error if the query fails.
 */
async function readUserStories(projectName, projectVersion) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };
        const document = await ProjectDocumentation.findOne(filter).select('userStories userStoriesPdfFileName lastUserStoriesGenerated').lean();

        if (!document || !document.userStories) {
            console.log(`No user stories found for ${projectName}/${projectVersion}`);
            return null;
        }

        return {
            userStories: document.userStories,
            userStoriesPdfFileName: document.userStoriesPdfFileName,
            lastUserStoriesGenerated: document.lastUserStoriesGenerated
        };

    } catch (err) {
        console.error(`Error reading user stories for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error reading user stories: ${err.message}`);
    }
}

/**
 * Updates a specific field of a user story.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow containing the story.
 * @param {string} storyId - The ID of the story to update.
 * @param {string} field - The field to update ('storyDetails' or 'acceptanceCriteria' or 'testCases').
 * @param {string} value - The new value for the field.
 * @returns {Promise<Object>} - Returns the updated document.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function updateUserStory(projectName, projectVersion, dataFlowName, storyId, field, value) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };
        
        // Find the document first
        const doc = await ProjectDocumentation.findOne(filter);
        
        if (!doc || !doc.userStories || !doc.userStories.dataFlows) {
            throw new Error(`User stories not found for ${projectName}/${projectVersion}`);
        }

        // Find the data flow
        const dataFlow = doc.userStories.dataFlows.find(df => df.dataFlowName === dataFlowName);
        if (!dataFlow || !dataFlow.features) {
            throw new Error(`Data flow not found: ${dataFlowName}`);
        }

        // Find and update the specific story within the data flow's features
        let storyFound = false;
        for (const feature of dataFlow.features) {
            const story = feature.userStories.find(s => s.storyId === storyId);
            if (story) {
                if (field === 'storyDetails' || field === 'acceptanceCriteria' || field === 'testCases') {
                    story[field] = value;
                    storyFound = true;
                    break;
                } else {
                    throw new Error(`Invalid field: ${field}. Only 'storyDetails', 'acceptanceCriteria', and 'testCases' can be updated.`);
                }
            }
        }

        if (!storyFound) {
            throw new Error(`Story not found: ${storyId} in data flow: ${dataFlowName}`);
        }

        // Mark the nested field as modified so Mongoose detects the change
        doc.markModified('userStories');
        
        // Save the updated document
        await doc.save();
        
        console.log(`User story ${storyId} in data flow ${dataFlowName} updated successfully for ${projectName}/${projectVersion}`);
        
        return doc;

    } catch (err) {
        console.error(`Error updating user story ${storyId} in data flow ${dataFlowName} for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error updating user story: ${err.message}`);
    }
}

/**
 * Creates a new lineage generation job.
 * Cancels any previous pending/running jobs for the same project.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {number} totalDataFlows - Total number of dataflows in the project.
 * @returns {Promise<Object>} - Returns the created job with jobId.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function createLineageJob(projectName, projectVersion, totalDataFlows = 0) {
    await connectToDatabase(dbName);
    
    try {
        // Clean up old completed/failed jobs before creating new one
        await cleanupOldJobs(projectName, projectVersion, 'lineage');
        
        // Cancel any previous pending/running jobs for this project
        await LineageJob.updateMany(
            {
                projectName,
                projectVersion,
                status: { $in: ['pending', 'running'] }
            },
            {
                status: 'failed',
                error: 'Cancelled by new lineage generation request',
                completedAt: new Date()
            }
        );

        // Create new job with UUID
        const jobId = crypto.randomUUID();
        
        const job = await LineageJob.create({
            jobId,
            projectName,
            projectVersion,
            status: 'pending',
            progress: 0,
            totalDataFlows,
            processedDataFlows: 0
        });

        console.log(`Lineage job created: ${jobId} for ${projectName}/${projectVersion}`);
        
        return job;

    } catch (err) {
        console.error(`Error creating lineage job for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error creating lineage job: ${err.message}`);
    }
}

/**
 * Updates the status and progress of a lineage job.
 * 
 * @param {string} jobId - The UUID of the job.
 * @param {Object} updates - Object containing fields to update (status, progress, error, etc.)
 * @returns {Promise<Object>} - Returns the updated job.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function updateLineageJobStatus(jobId, updates) {
    await connectToDatabase(dbName);
    
    try {
        const updateData = { ...updates };
        
        // Auto-set timestamps based on status
        if (updates.status === 'running' && !updates.startedAt) {
            updateData.startedAt = new Date();
        }
        if ((updates.status === 'completed' || updates.status === 'failed') && !updates.completedAt) {
            updateData.completedAt = new Date();
        }

        const job = await LineageJob.findOneAndUpdate(
            { jobId },
            updateData,
            { new: true }
        );

        if (!job) {
            throw new Error(`Lineage job not found: ${jobId}`);
        }

        // Schedule automatic deletion for completed/failed jobs
        if (job.status === 'completed') {
            setTimeout(async () => {
                try {
                    await LineageJob.deleteOne({ jobId });
                    console.log(`Auto-deleted completed lineage job: ${jobId}`);
                } catch (err) {
                    console.error(`Error auto-deleting job ${jobId}:`, err.message);
                }
            }, COMPLETED_JOB_RETENTION_MS);
        } else if (job.status === 'failed') {
            setTimeout(async () => {
                try {
                    await LineageJob.deleteOne({ jobId });
                    console.log(`Auto-deleted failed lineage job: ${jobId}`);
                } catch (err) {
                    console.error(`Error auto-deleting job ${jobId}:`, err.message);
                }
            }, FAILED_JOB_RETENTION_MS);
        }

        return job;

    } catch (err) {
        console.error(`Error updating lineage job ${jobId}:`, err.message);
        throw new Error(`Error updating lineage job status: ${err.message}`);
    }
}

/**
 * Gets the status of a lineage job.
 * 
 * @param {string} jobId - The UUID of the job.
 * @returns {Promise<Object|null>} - Returns the job or null if not found.
 * @throws {Error} - Throws an error if the query fails.
 */
async function getLineageJobStatus(jobId) {
    await connectToDatabase(dbName);
    
    try {
        const job = await LineageJob.findOne({ jobId }).lean();

        if (!job) {
            console.log(`Lineage job not found: ${jobId}`);
            return null;
        }

        return job;

    } catch (err) {
        console.error(`Error getting lineage job status for ${jobId}:`, err.message);
        throw new Error(`Error getting lineage job status: ${err.message}`);
    }
}

/**
 * Saves lineage data to the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {Array} lineageData - Array of lineage objects for each flow containing:
 *   - flowName: Name of the data flow
 *   - mermaidDiagram: Mermaid diagram syntax
 *   - summary: Brief summary of the lineage
 * @returns {Promise<Object>} - Returns the saved/updated document.
 * @throws {Error} - Throws an error if the operation fails.
 */
async function saveLineageData(projectName, projectVersion, lineageData) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };

        const updateData = {
            lineage: lineageData || [],
            lastLineageGenerated: new Date()
        };

        // Only set projectType if document doesn't exist
        const options = {
            upsert: true,
            new: true,
            runValidators: true,
            setDefaultsOnInsert: true
        };

        // Use $setOnInsert for fields that should only be set on creation
        const update = {
            $set: updateData,
            $setOnInsert: {
                projectName,
                projectVersion,
                projectType: 'Unknown' // Will be overwritten if doc exists
            }
        };

        const savedDoc = await ProjectDocumentation.findOneAndUpdate(filter, update, options);
        
        console.log(`Lineage data saved successfully for ${projectName}/${projectVersion}`);
        
        return savedDoc;

    } catch (err) {
        console.error(`Error saving lineage data for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error saving lineage data: ${err.message}`);
    }
}

/**
 * Reads lineage data from the database.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @returns {Promise<Object|null>} - Returns lineage data or null if not found.
 * @throws {Error} - Throws an error if the query fails.
 */
async function readLineageData(projectName, projectVersion) {
    await connectToDatabase(dbName);
    
    try {
        const filter = { projectName, projectVersion };
        const document = await ProjectDocumentation.findOne(filter).select('lineage lastLineageGenerated').lean();

        if (!document || !document.lineage || document.lineage.length === 0) {
            console.log(`No lineage data found for ${projectName}/${projectVersion}`);
            return null;
        }

        return {
            lineage: document.lineage,
            lastLineageGenerated: document.lastLineageGenerated
        };

    } catch (err) {
        console.error(`Error reading lineage data for ${projectName}/${projectVersion}`);
        console.error(err.message, err.stack);
        throw new Error(`Error reading lineage data: ${err.message}`);
    }
}

module.exports = {
    createDocumentationJob,
    updateJobStatus,
    getJobStatus,
    saveProjectDocumentation,
    readProjectDocumentation,
    deleteProjectDocumentation,
    listDocumentationJobs,
    createUserStoriesJob,
    updateUserStoriesJobStatus,
    getUserStoriesJobStatus,
    saveUserStories,
    readUserStories,
    updateUserStory,
    createLineageJob,
    updateLineageJobStatus,
    getLineageJobStatus,
    saveLineageData,
    readLineageData
};
