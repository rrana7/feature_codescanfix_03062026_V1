// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const knex = require('knex');
const path = require('path');
// Import cloud platform database interface (auto-selects AWS/Azure based on STORAGE_PROVIDER env)
const { downloadDatabaseFile, uploadDatabaseFile } = require('../interfaces/CloudPlatform_Interface_Databases.js');

// Determine storage provider
const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

// Other database config data
const DATABASE_CONFIGS = {
    sqlite3: {
        useNullAsDefault: true
    }
};

/**
 * Executes a provided SQL query and returns the results from the database.
 * 
 * @param {string} client - The database client to use (e.g., 'pg', 'sqlite3').
 * @param {Object} connection - The connection configuration object for the database.
 *                              This should include properties such as host, user,
 *                              database, and other necessary connection settings.
 * @param {string} queryText - The SQL query text to execute.
 * 
 * @returns {Promise<Array<Object>>} - A promise that resolves to an array of objects, 
 *                                     each representing a row returned by the query. 
 *                                     If an error occurs, it is thrown to be handled by the caller.
 */
async function getDataFromQuery(client, connection, queryText) {
    // Get database name from connection
    const databaseName = connection.filename || '';

    // Lookup other config
    const otherConfig = DATABASE_CONFIGS[client] || {};

    // Fix file path if SQLite
    if (databaseName) {
        if (storageProvider === 'AWS' || storageProvider === 'AZURE') {
            // Download the database file from cloud storage to local disk
            await downloadDatabaseFile(databaseName);
        }
        connection.filename = path.resolve(__dirname, '../databases', databaseName);
    }

    // Decode client if redshift
    client = client === 'redshift' ? 'pg' : client;

    // Establish connection using knex
    const knexInstance = knex({ client, connection, ...otherConfig });

    try {
        const data = await knexInstance.raw(queryText);
        
        // Depending on the client, `data` might have different structures.
        // For PostgreSQL, data.rows is typically used.
        return data.rows || data;  

    } catch (error) {
        throw new Error(`Error executing query ${queryText}: ${error.message}`);
        
    } finally {
        // Close the database connection
        await knexInstance.destroy();

        if ((storageProvider === 'AWS' || storageProvider === 'AZURE') && databaseName) {
            // Upload the updated database file back to cloud storage
            await uploadDatabaseFile(databaseName);
        }
    }
}

/**
 * Ensures the specified table exists, creates it if it doesn't, optionally truncates it, and inserts data.
 *
 * @param {string} client - The database client to use (e.g., 'pg', 'sqlite3', 'redshift').
 * @param {Object} connection - The connection configuration object for the database.
 *                              This should include properties such as host, user, 
 *                              database, and other necessary connection settings.
 * @param {string} tableName - The name of the table to insert data into.
 * @param {Array<Object>} rowData - The data to be inserted as an array of objects, where each object 
 *                                  represents a row and keys are column names with values being column values.
 * @param {boolean} [truncate=false] - Optional parameter to specify whether to truncate the table before inserting data.
 *
 * @returns {Promise<Array<Object>>} - A promise that resolves to an array of objects representing the inserted rows. 
 *                                     If an error occurs, it is thrown to be handled by the caller.
 */
async function insertDataToTable(client, connection, tableName, headers, rowData, truncate = false) {
    // Get database name from connection
    const databaseName = connection.filename || '';

    // Lookup other config
    const otherConfig = DATABASE_CONFIGS[client] || {};

    // Fix file path if SQLite
    if (databaseName) {
        if (storageProvider === 'AWS' || storageProvider === 'AZURE') {
            // Download the database file from cloud storage to local disk
            await downloadDatabaseFile(databaseName);
        }
        connection.filename = path.resolve(__dirname, '../databases', databaseName);
    }

    // Establish connection using knex
    const knexInstance = knex({ client, connection, ...otherConfig });

    try {
        // Check if table exists
        const exists = await knexInstance.schema.hasTable(tableName);

        // Create table if it doesn't exist
        if (!exists) {
            await knexInstance.schema.createTable(tableName, (table) => {
                // Define table structure based on rowData keys, assuming all values are strings
                // Adjust this based on your specific needs and data types

                if (headers && headers.length > 0) {
                    for (const header of headers) {
                        table.string(header);
                    }
                } else {
                    const sampleRow = rowData[0];  // Use the first row to determine the table schema
                    for (const key in sampleRow) {
                        if (Object.prototype.hasOwnProperty.call(sampleRow, key)) {
                            table.string(key);
                        }
                    }
                }
                
                // Add an auto-incrementing primary key column
                table.increments('id').primary();
            });
        }

        // Truncate the table if the truncate flag is true
        if (truncate && exists) {
            await knexInstance(tableName).truncate();
        }

        // Insert the row data
        await knexInstance(tableName).insert(rowData);

        // Return inserted row data
        return rowData;
    
    } catch (error) {
        throw new Error(`Error managing table ${tableName} or inserting data: ${error.message}`);
    
    } finally {
        // Close the database connection
        await knexInstance.destroy();

        if ((storageProvider === 'AWS' || storageProvider === 'AZURE') && databaseName) {
            // Upload the updated database file back to cloud storage
            await uploadDatabaseFile(databaseName);
        }
    }
}

module.exports = {
    getDataFromQuery,
    insertDataToTable
};
