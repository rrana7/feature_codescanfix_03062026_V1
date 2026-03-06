// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');
const collectionName = 'roles';

// Load environment variables
require('dotenv').config();

// Define schema for User documents
const docSchema = new mongoose.Schema({
    roleName: { type: String, required: true, index: { unique: true } },
    entitlements: {
        isApplicationManager: { type: Boolean, default: false },
        createProject: { type: Boolean, default: true },
        updateProject: { type: Boolean, default: true },
        deleteProject: { type: Boolean, default: true },
        downloadProject: { type: Boolean, default: true },
        generateCode: { type: Boolean, default: true }
    }
}, { timestamps: true });


// Initialize database connections
const dbName = process.env.DB_USER_ROLES_DATA;
DatabaseConnector.connectToDatabase(mongoose, dbName);

/* Get Mongoose model associated with target collection */
function getModel() {
    return mongoose.model(collectionName, docSchema, collectionName);
}

const Role = getModel();

/**
 * Retrieves all roles from the database.
 * @returns {Promise<Array>} - A promise that resolves with an array of roles.
 */
async function getRoles() {
    try {
        const roles = await Role.aggregate([
            {
                $project: {
                    _id: 1,
                    roleName: 1,
                    createProject: "$entitlements.createProject",
                    updateProject: "$entitlements.updateProject",
                    deleteProject: "$entitlements.deleteProject",
                    downloadProject: "$entitlements.downloadProject",
                    generateCode: "$entitlements.generateCode",
                    isApplicationManager: "$entitlements.isApplicationManager"
                }
            }]);
        return roles;
    } catch (err) {
        console.error(`Error getting list of roles`, err);
        throw new Error('GET_ROLES_FAILED');
    }
}

/**
 * Creates a new role in the database.
 * @param {Object} data - Data containing the role information.
 * @returns {Promise<Object>} - A promise that resolves with the created role document.
 */
async function createRole(data) {
    const { roleName } = data;
    const existingRole = await Role.findOne({ roleName: roleName }).lean();

    if (existingRole) {
        throw new Error('Role already exists');
    }
    const role = await new Role(data).save();
    return role;
}

/**
 * Updates a role document based on the role's ID.
 * @param {string} id - The ID of the role to be updated.
 * @param {Object} data - Data containing the updated role information.
 * @returns {Promise<Object>} - A promise that resolves with the result of the update operation.
 */
async function updateRole(id, data) {
    const updateData = { ...data };

    const result = await Role.updateOne({ _id: id }, { $set: updateData });
    if (result.modifiedCount === 0) {
        throw new Error('ROLE_NOT_FOUND_OR_UNCHANGED');
    }
    return result;
}

/**
 * Deletes a role document based on the role's ID.
 * @param {string} id - The ID of the role to be deleted.
 * @returns {Promise<Object>} - A promise that resolves with the result of the delete operation.
 */
async function deleteRole(id) {
    const result = await Role.deleteOne({ _id: id });
    if (result.deletedCount === 0) {
        throw new Error('Role not found.');
    }
    return result;
}

/**
 * Retrieves the details of a specific role by its ID.
 * @param {string} id - The ID of the role to fetch details for.
 * @returns {Promise<Object>} - A promise that resolves with the role document.
 */
async function getRoleDetails(id) {
    const projection = {
        roleName: 1,
        entitlements: 1
    }
    let result = await Role.findOne({ _id: id }, projection);
    for (var attrname in result.entitlements) { result[attrname] = result.entitlements[attrname]; }
    delete result.entitlements;
    return result;
}


module.exports = {
    getRoles,
    createRole,
    updateRole,
    deleteRole,
    getRoleDetails
}