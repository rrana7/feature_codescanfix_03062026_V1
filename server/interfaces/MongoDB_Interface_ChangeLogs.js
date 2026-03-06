// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Load environment variables
require('dotenv').config();

// Define schema for project documents
const docSchema = new mongoose.Schema({
    projectName: { type: String, required: true },
    projectVersion: { type: String, required: true },
    dataFlowName: { type: String, required: true },
    user: { type: String, required: true },
    jiraId: { type: String },
    comments: { type: String }
}, { timestamps: true });


// Initialize database connections
const dbName = process.env.DB_CHANGE_LOGS;
DatabaseConnector.connectToDatabase(mongoose, dbName);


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
 * Creates a change log entry for a specific project using provided details.
 * @param {string} jiraId - The JIRA identifier for the change.
 * @param {string} comments - The comments associated with the change.
 * @param {string} projectName - The name of the project for which the change is being logged.
 * @param {string} projectVersion - The version of the project at the time of the change.
 * @param {string} dataFlowName - The name of the data flow affected by this change.
 * @param {string} user - The user who is responsible for the change.
 * @returns {Promise<Object>} - A promise that resolves with the newly created document.
 */
async function createChangeLogs(jiraId, comments, projectName, projectVersion, dataFlowName, user) {

    let ChangeLogs = getModel(projectName)

    const newDoc = new ChangeLogs({
        jiraId, 
        comments, 
        projectName, 
        projectVersion, 
        dataFlowName, 
        user
    });

    return await newDoc.save();
}

/**
 * Retrieves change logs for a specific project based on a query.
 * @param {string} project - The name of the project to query change logs.
 * @param {Object} query - The query object to filter the logs (default is an empty object).
 * @param {Object} projection - The projection object to specify or restrict fields to return (default is an empty object).
 * @returns {Promise<Object>} - A promise that resolves with an object containing success status and result of the query.
 */
async function readChangeLogs(project, query = {}, projection = {}) {
    try {
        const collection = getModel(project);
        const result = await collection.find(query, projection);
        return result;
        
    } catch (err) {
        console.error(`Error reading change logs for project: ${project}`);
        console.error(err, err.stack);
        throw new Error(`Error reading change logs: ${err.message}`);
    }
}

module.exports = {
    createChangeLogs,
    readChangeLogs
}