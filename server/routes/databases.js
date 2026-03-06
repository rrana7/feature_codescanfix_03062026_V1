'use strict';

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');

// Import interface to handle files
const lifh = require('../interfaces/Local_Interface_FileHandler.js');

// Import cloud platform database interface (auto-selects AWS/Azure based on STORAGE_PROVIDER env)
const cloudDatabases = require('../interfaces/CloudPlatform_Interface_Databases.js');

// Define the relative path for database files
const databasesDirectory = path.join(__dirname, '../databases');

// Store SQLite DB location from environment variable
const sqliteDbLocation = process.env.SQLITE_DB_LOCATION;

// Ensure key directories exist
lifh.ensureDirectoryExistsSync(databasesDirectory);

// Determine if cloud storage is being used
const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();
const useCloudStorage = storageProvider === 'AWS' || storageProvider === 'AZURE';

// Route to get a list of SQLite database files from the 'databases' directory
router.get('/databases/sqlite', async (req, res) => {
    try {
        let dbFiles;

        if (useCloudStorage) {
            dbFiles = await cloudDatabases.listDatabaseFiles();
        } else {
            const files = fs.readdirSync(databasesDirectory);
            dbFiles = files.filter(file => path.extname(file).toLowerCase() === '.db');
            dbFiles.sort((a, b) => a.localeCompare(b));
        }

        res.json(dbFiles);
        
    } catch (error) {
        console.error('Error reading database files:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;
