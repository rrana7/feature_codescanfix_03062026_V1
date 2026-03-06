// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const fs = require('fs');

const { getObject, listObjects, putObject } = require('./Azure_ADLS_Interface_FileHandler.js');
const { writeFileBuffer, readFileBuffer } = require('./Local_Interface_FileHandler.js');

// Name of container to store database files
const containerName = process.env.ADLS_SQLITE_DB_CONTAINER_NAME;

// Prefix containing database files
const prefix = process.env.ADLS_SQLITE_DB_PREFIX;

// Directory to save downloaded database files
const databasesDirectory = path.join(__dirname, '../databases');

/**
 * Retrieves a list of database file names from the ADLS container with the specified prefix.
 *
 * @returns {Promise<string[]>} - A promise that resolves to an array of database file names.
 */
async function listDatabaseFiles() {
    try {
        const objectKeys = await listObjects(null, containerName, prefix);

        const dbFiles = objectKeys
            .filter(key => path.extname(key).toLowerCase() === '.db')
            .map(key => path.basename(key));

        dbFiles.sort((a, b) => a.localeCompare(b));

        return dbFiles;

    } catch (err) {
        console.error(`Error listing database files from ADLS: ${err.message}`);
        throw new Error(`Failed to list database files: ${err.message}`);
    }
}

/**
 * Downloads a database file from the ADLS container and saves it to the local databases directory.
 *
 * @param {string} databaseName - The name of the database file to download.
 * @returns {Promise<string>} - A promise that resolves to the local file path of the downloaded database file.
 */
async function downloadDatabaseFile(databaseName) {
    const adlsFilePath = `${prefix}/${databaseName}`;
    const localFilePath = path.join(databasesDirectory, databaseName);
    
    try {
        const fileContent = await getObject(null, containerName, adlsFilePath);
        writeFileBuffer(localFilePath, fileContent);
        return localFilePath;

    } catch (err) {
        if (err.message.includes('Failed to retrieve object') && err.message.includes('does not exist')) {
            console.warn(`Database file not found in ADLS: ${adlsFilePath}`);
            return null;
        } else {
            console.error(`Error downloading or writing database file: ${err.message}`);
            throw new Error(`Failed to download or write database file: ${err.message}`);
        }
    }
}

/**
 * Uploads a database file from the local databases directory to the ADLS container.
 *
 * @param {string} databaseName - The name of the database file to upload.
 * @returns {Promise<void>} - A promise that resolves when the upload is complete.
 */
async function uploadDatabaseFile(databaseName) {
    try {
        const localFilePath = path.join(databasesDirectory, databaseName);
        const adlsFilePath = `${prefix}/${databaseName}`;

        if (!fs.existsSync(localFilePath)) {
            throw new Error(`Database file not found: ${localFilePath}`);
        }

        const fileContent = readFileBuffer(localFilePath);

        await putObject(null, containerName, adlsFilePath, fileContent, 'application/octet-stream');

    } catch (err) {
        console.error(`Error uploading database file to ADLS: ${err.message}`);
        throw new Error(`Failed to upload database file: ${err.message}`);
    }
}

module.exports = {
    listDatabaseFiles,
    downloadDatabaseFile,
    uploadDatabaseFile
};
