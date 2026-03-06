// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const bcrypt = require('bcryptjs');
const { Mongoose } = require('mongoose');
const miu = require('./MongoDB_Interface_Roles');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');
const SALT_WORK_FACTOR = 10;
const collectionName = 'users';
const DefaultPassword = process.env.DEFAULT_USER_PASSWORD;

// Load environment variables
require('dotenv').config();

// Define schema for User documents
const docSchema = new mongoose.Schema({
    username: { type: String, required: true, index: { unique: true } },
    email: { type: String, required: true },
    password: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    isApplicationManager: { type: Boolean, default: false },
    invalidLoginAttempts: { type: Number },
    lastLoginDate: { type: String },
    passwordExpiryDate: { type: String },
    entitlements: {
        isApplicationManager: { type: Boolean, default: false },
        createProject: { type: Boolean, default: true },
        updateProject: { type: Boolean, default: true },
        deleteProject: { type: Boolean, default: true },
        downloadProject: { type: Boolean, default: true },
        generateCode: { type: Boolean, default: true }
    },
    role: { type: String },
    toolbarPreferences: {
        visibleButtons: { 
            type: [String], 
            default: ['run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 'envVars', 'settings', 'apiSettings', 'delete']
        },
        buttonOrder: { 
            type: [String], 
            default: ['run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 'envVars', 'settings', 'apiSettings', 'delete']
        }
    }
}, { timestamps: true });

// Initialize database connections
const dbName = process.env.DB_ADMIN_DATA;
DatabaseConnector.connectToDatabase(mongoose, dbName);

/**
 * Get Mongoose model associated with target collection
 * @returns {Object} - The Mongoose model for the User collection
 */
function getModel() {
    return mongoose.model(collectionName, docSchema, collectionName);
}

const User = getModel();

/**
 * Retrieves a list of user documents from the database, excluding sensitive information.
 * @returns {Promise<Array>} - A promise that resolves with an array of user documents.
 */
async function getUsersList() {
    try {
        const projection = {
            _id: 0,
            username: 1,
            email: 1,
            isActive: 1,
            role: 1,
            entitlements: 1
        };

        let users = await User.find({}, projection);
        
        for(let user of users) {
            user = user._doc;
            if(user.role && user.role !== "") {
                const roleDetails = await miu.getRoleDetails(user.role);
                user['entitlements'] = roleDetails._doc.entitlements;
            }
        };
        
        return users;
    } catch (err) {
        console.error(`Error getting list of Users`, err);
        throw new Error('GET_USERS_FAILED');
    }
}

/**
 * Gets a user by their ID from the database.
 * @param {string} userId - The ID of the user to retrieve.
 * @returns {Promise<Object>} - A promise that resolves with the user document.
 */
async function getUserById(userId) {
    try {
        const projection = {
            _id: 1,
            username: 1,
            email: 1,
            isActive: 1,
            role: 1
        };

        const user = await User.findById(userId, projection);
        return user;
    } catch (err) {
        console.error(`Error getting user by ID: ${userId}`, err);
        return null;
    }
}

/**
 * Creates a new user document in the database with a hashed credential.
 * @param {Object} data - The user data to create a new document.
 * @returns {Promise<Object>} - A promise that resolves with the created user document.
 */
async function createUser(data) {
    const { username, email, password = DefaultPassword } = data;
    const existingUser = await User.findOne({ $or: [{ username }, { email }] }).lean();

    if (existingUser) {
        throw new Error('User already exists');
    }

    const salt = bcrypt.genSaltSync(SALT_WORK_FACTOR);
    const hash = bcrypt.hashSync(password, salt);
    data.password = hash;

    const user = await new User(data).save();
    return user;
}

/**
 * Updates a user document based on provided data.
 * @param {Object} data - Data containing the username and fields to update, or a flag to delete the user.
 * @returns {Promise<Object>} - A promise that resolves with the result of the update or delete operation.
 */
async function updateUser(username, data) {
    const updateData = { ...data };
    delete updateData.username;
    delete updateData.deleteUser;

    const result = await User.updateOne({ username }, { $set: updateData });
    if (result.modifiedCount === 0) {
        throw new Error('USER_NOT_FOUND_OR_UNCHANGED');
    }
    return result;
}

/**
 * Deletes a user document based on the username.
 * @param {Object} data - Data containing the username of the user to delete.
 * @returns {Promise<Object>} - A promise that resolves with the result of the delete operation.
 */
async function deleteUser(username) {
    const result = await User.deleteOne({ username: username });
    if (result.deletedCount === 0) {
        throw new Error('User not found.');
    }
    return result;
}

/**
 * Compares a provided credential with a stored hashed credential to check for a match.
 * @param {string} pwd - The plaintext credential provided for login.
 * @param {string} oldPwd - The stored hashed credential to compare against.
 * @returns {boolean} - Returns true if the credentials match, false otherwise.
 */
function comparePassword(pwd, oldPwd) {
    const matched = bcrypt.compareSync(pwd, oldPwd);
    return matched;
}

/**
 * Authenticates a user based on the provided username and credential.
 * @param {Object} data - Data containing the username and credential for authentication.
 * @returns {Promise<Object>} - A promise that resolves with the authenticated user document.
 */
async function login(data) {
    const { userName, password } = data;

    const findQuery = {
        $or: [
            { username: userName },
            { email: userName }
        ]
    };
    let user = await User.findOne(findQuery);

    if (!user) {
        throw new Error('Invalid username or password. Please try again');
    }

    if (!user.isActive) {
        throw new Error('User is not Active. Please contact an application admin!');
    }

    const isPasswordMatched = comparePassword(password, user.password);
    if (!isPasswordMatched) {
        let temploginAttempt = user.invalidLoginAttempts ? user.invalidLoginAttempts + 1 : 1;
        await User.updateOne(findQuery, { $set: { invalidLoginAttempts: temploginAttempt } });

        if (temploginAttempt >= 3) {
            await User.updateOne(findQuery, { $set: { isActive: false } });
            throw new Error('Account has been locked due to too many invalid login attempts. Please contact an application admin.');
        } else {
            throw new Error('Invalid username or password. Please try again');
        }
    }

    const currDate = new Date();
    await User.updateOne(findQuery, { $set: { invalidLoginAttempts: 0, lastLoginDate: currDate.toDateString() } });
    return user;
}

/**
 * Allows a user to reset their credential, provided they can authenticate with the old credential.
 * @param {Object} data - Data containing the username, old credential, and new credential.
 * @returns {Promise<string>} - A promise that resolves with a success message upon credential change.
 */
async function resetPassword(data) {
    const { username, oldPassword, newPassword, confirmPassword } = data;

    const user = await User.findOne({ username: username }).lean();
    if (!user) {
        throw new Error('User not found.');
    }

    // Check if the provided oldPassword matches the stored hash
    const isCredentialCorrect = bcrypt.compareSync(oldPassword, user.password);
    if (!isCredentialCorrect) {
        throw new Error('Old Password is incorrect.');
    }

    // Generate new credential hash
    const salt = bcrypt.genSaltSync(SALT_WORK_FACTOR);
    const hash = bcrypt.hashSync(newPassword, salt);

    const response = await User.updateOne({ username: username }, { $set: { password: hash } });
    if (response.modifiedCount === 0) {
        throw new Error('Credential update failed.'); // Use a more descriptive error if necessary
    }

    return 'Password Changed Successfully!';
}
/**
 * Retrieves the permissions for a specific user based on their user ID.
 * @param {string} id - The user ID for which to fetch permissions.
 * @returns {Promise<Object>} - A promise that resolves with an object containing user details and entitlements.
 */
const getUserPermissions = async (id) => {
    // Attempt to find the user by their ID in the database
    const result = await User.findOne({_id: id});
    
    // If the user exists, process and return their permissions and details
    if (result) {
        let userObj = {
            _id: id,
            username: result.username,
            isActive: result.isActive,
            role: result.role,
            entitlements: result.entitlements
        };

        // If a user role exists and it is not an empty string, fetch additional role details
        if (result.role && result.role !== "") {
            const roleDetails = await miu.getRoleDetails(result.role);
            userObj.entitlements = roleDetails.entitlements; // Update entitlements with detailed role information
        }

        return userObj;
    } else {
        // Throw an error if no user could be found with the provided ID
        throw new Error("Default entitlements not found");
    }
}

/**
 * Updates the toolbar preferences for a specific user
 * @param {string} username - The username of the user
 * @param {Object} toolbarPreferences - Object containing visibleButtons and buttonOrder arrays
 * @returns {Promise<Object>} - The updated toolbar preferences
 */
async function updateToolbarPreferences(username, toolbarPreferences) {
    try {
        const { visibleButtons, buttonOrder } = toolbarPreferences;
        
        // Validate inputs
        if (!Array.isArray(visibleButtons) || !Array.isArray(buttonOrder)) {
            throw new Error('visibleButtons and buttonOrder must be arrays');
        }

        const response = await User.updateOne(
            { username: username },
            { 
                $set: { 
                    'toolbarPreferences.visibleButtons': visibleButtons,
                    'toolbarPreferences.buttonOrder': buttonOrder
                } 
            }
        );

        if (response.modifiedCount === 0) {
            throw new Error('Toolbar preferences update failed');
        }

        return { visibleButtons, buttonOrder };
    } catch (error) {
        console.error('Error updating toolbar preferences:', error);
        throw error;
    }
}

/**
 * Retrieves the toolbar preferences for a specific user
 * @param {string} username - The username of the user
 * @returns {Promise<Object>} - Object containing visibleButtons and buttonOrder arrays
 */
async function getToolbarPreferences(username) {
    try {
        const user = await User.findOne({ username: username }, { toolbarPreferences: 1 });
        
        if (!user) {
            throw new Error('User not found');
        }

        // Return default preferences if not set
        if (!user.toolbarPreferences) {
            return {
                visibleButtons: ['run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 'envVars', 'settings', 'apiSettings', 'delete'],
                buttonOrder: ['run', 'save', 'edit', 'duplicate', 'import', 'generate', 'dataModel', 'envVars', 'settings', 'apiSettings', 'delete']
            };
        }

        return user.toolbarPreferences;
    } catch (error) {
        console.error('Error retrieving toolbar preferences:', error);
        throw error;
    }
}


module.exports = {
    login,
    getUsersList,
    getUserById,
    createUser,
    updateUser,
    resetPassword,
    deleteUser,
    getUserPermissions,
    updateToolbarPreferences,
    getToolbarPreferences
};