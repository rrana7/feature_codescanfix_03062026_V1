// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const moment = require('moment');
const { Mongoose } = require('mongoose');
const crypto = require('crypto');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Load environment variables
require('dotenv').config(); 

// Encryption key and initialization vector
let ENCRYPTION_KEY; // Must be 32 bytes for AES-256
const IV_LENGTH = 16; // IV length for AES-256

// Load environment variables
require('dotenv').config();

// Define schema for credentials documents
const docSchema = new mongoose.Schema({
    name: { type: String, required: true, index: { unique: true } },
    type: { type: String, required: true },
    data: { type: String, required: true }
}, { timestamps: true });

// Stores Mongoose model instance
let Credentials; 

// Initialize database connections
const dbName = process.env.DB_CREDENTIALS_DATA;
DatabaseConnector.connectToDatabase(mongoose, dbName).then(() => {
    // Get encryption key after connection
    const dbSecret = JSON.parse(process.env.DB_SECRET);
    ENCRYPTION_KEY = dbSecret.encryptionKey;
    // Set the Mongoose model for the 'credentials' collection
    Credentials = mongoose.model('Credentials', docSchema, 'credentials');
});

/**\n * Creates a document in the credentials collection.
 * 
 * @param {string} type - The type of the credential.
 * @param {string} name - The name of the credential.
 * @param {Object} data - The data of the credential as a JSON object.
 * @returns {Promise<Object>} - Returns the created document if successful.
 * @throws {Error} - Throws an error if the document creation fails.
 */
async function createCredential(type, name, data) {
    try {        
        // Define the filter for finding existing documents
        const filter = {
            type,
            name
        };

        // Check if the document already exists
        const existingDoc = await Credentials.findOne(filter, { _id: 1 });

        if (existingDoc) {
            // Document already exists, throw an error
            throw new Error(`Document already exists with the provided type and name: ${JSON.stringify(filter)}`);

        } else {
            // Encrypt the data before saving
            const encryptedData = encrypt(data);

            // Create a new document
            const newDoc = new Credentials({
                type,
                name,
                data: encryptedData
            });

            // Save the new document to the database
            const savedDoc = await newDoc.save();
            return savedDoc;
        }

    } catch (err) {
        console.error(`Error creating document with type: ${type}, name: ${name}`);
        console.error(err.message, err.stack);
        
        // Rethrow the error after logging
        throw new Error(`Error creating document: ${err.message}`);
    }
}

/**
 * Reads a document from the credentials collection.
 * 
 * @param {string} type - The type of the credential.
 * @param {string} name - The name of the credential.
 * @returns {Promise<Object>} - Returns the found document with decrypted data if successful.
 * @throws {Error} - Throws an error if the document is not found or query fails.
 */
async function readCredential(type, name) {
    try {
        // Define the filter for finding the document
        const filter = { type, name };

        // Find the document
        const document = await Credentials.findOne(filter, { type: 1, name: 1, data: 1 }).lean();

        if (!document) {
            throw new Error(`Document not found with the provided type and name: ${JSON.stringify(filter)}`);
        }

        // Decrypt the data before returning
        document.data = decrypt(document.data);

        return document;

    } catch (err) {
        console.error(`Error reading document with type: ${type}, name: ${name}`);
        console.error(err.message, err.stack);
        
        // Rethrow the error after logging
        throw new Error(`Error reading document: ${err.message}`);
    }
}

/**
 * Updates a document in the credentials collection.
 * 
 * @param {string} type - The type of the credential.
 * @param {string} name - The name of the credential.
 * @param {Object} data - The new data for the credential as a JSON object.
 * @returns {Promise<Object>} - Returns the updated document if successful.
 * @throws {Error} - Throws an error if the document update fails.
 */
async function updateCredential(type, name, data) {
    try {
        // Encrypt the data before updating
        const encryptedData = encrypt(data);

        // Define the filter for finding the document
        const filter = { type, name };

        // Update the document
        const updatedDoc = await Credentials.findOneAndUpdate(filter, { data: encryptedData }, { new: true, runValidators: true });

        if (!updatedDoc) {
            throw new Error(`Document not found for update with the provided type and name: ${JSON.stringify(filter)}`);
        }

        return updatedDoc;

    } catch (err) {
        console.error(`Error updating document with type: ${type}, name: ${name}`);
        console.error(err.message, err.stack);
        
        // Rethrow the error after logging
        throw new Error(`Error updating document: ${err.message}`);
    }
}

/**
 * Deletes a document from the credentials collection.
 * 
 * @param {string} type - The type of the credential.
 * @param {string} name - The name of the credential.
 * @returns {Promise<Object>} - Returns the deleted document if successful.
 * @throws {Error} - Throws an error if the document deletion fails.
 */
async function deleteCredential(type, name) {
    try {
        // Define the filter for finding the document
        const filter = { type, name };

        // Delete the document
        const deletedDoc = await Credentials.findOneAndDelete(filter);

        if (!deletedDoc) {
            throw new Error(`Document not found for deletion with the provided type and name: ${JSON.stringify(filter)}`);
        }

        return deletedDoc;

    } catch (err) {
        console.error(`Error deleting document with type: ${type}, name: ${name}`);
        console.error(err.message, err.stack);

        // Rethrow the error after logging
        throw new Error(`Error deleting document: ${err.message}`);
    }
}

/**
 * Lists documents from the credentials collection.
 * 
 * @returns {Promise<Array>} - Returns an array of documents with formatted dates.
 * @throws {Error} - Throws an error if the query fails.
 */
async function listCredentials() {
    try {
        // Find the documents
        const documents = await Credentials.find({}, { type: 1, name: 1, createdAt: 1, updatedAt: 1 });

        // Format dates using moment
        const formattedDocs = documents.map(doc => ({
            type: doc.type,
            name: doc.name,
            createdAt: moment(doc.createdAt).format('lll'),
            updatedAt: moment(doc.updatedAt).format('lll')
        }));

        return formattedDocs;

    } catch (err) {
        console.error(`Error listing documents with type: ${type}`);
        console.error(err.message, err.stack);

        // Rethrow the error after logging
        throw new Error(`Error listing documents: ${err.message}`);
    }
}

/**
 * Encrypts the given text using AES-256 encryption algorithm.
 *
 * @param {Object} text - The text (object) to encrypt.
 * @returns {string} - The encrypted text in hex format.
 */
function encrypt(text) {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
    let encrypted = cipher.update(JSON.stringify(text));
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
}

/**
 * Decrypts the given text using AES-256 decryption algorithm.
 *
 * @param {string} text - The encrypted text in hex format.
 * @returns {Object} - The decrypted text (object).
 */
function decrypt(text) {
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift(), 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return JSON.parse(decrypted.toString());
}

module.exports = {
    createCredential,
    readCredential,
    updateCredential,
    deleteCredential,
    listCredentials
};