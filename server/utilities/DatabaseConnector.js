// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Platform-agnostic database connector for MongoDB, DocumentDB, and CosmosDB
 * Supports: AWS (DocumentDB), Azure (CosmosDB), Local (MongoDB)
 * Azure CosmosDB MongoDB API uses connection string from Key Vault
 */

require('dotenv').config();
const { ManagedIdentityCredential, DefaultAzureCredential } = require('@azure/identity');
const KeyVaultConnector = require('./KeyVaultConnector');

/**
 * Get database connection configuration based on the platform
 * @param {string} dbName - The name of the database to connect to
 * @returns {Promise<Object>} - Connection configuration object with connectionString and connectionOptions
 */
async function getDatabaseConfig(dbName) {
    // Get provider from DOCUMENT_DB_PROVIDER, default to LOCAL_MONGODB if not set
    const provider = (process.env.DOCUMENT_DB_PROVIDER || 'LOCAL_MONGODB').toUpperCase();
    
    const dbSecret = JSON.parse(process.env.DB_SECRET || '{}');
    
    let connectionString;
    let connectionOptions;

    switch (provider.toUpperCase()) {
        case 'AWS_DOCUMENTDB':
            // AWS DocumentDB configuration
            connectionString = buildMongoConnectionString(dbName, dbSecret);
            connectionOptions = JSON.parse(process.env.DB_CONNECTION_OPTIONS || '{}');
            console.log(`Using AWS DocumentDB configuration for database: ${dbName}`);
            break;

        case 'AZURE_COSMOSDB':
            // Azure CosmosDB configuration
            const cosmosConfig = await getCosmosDBConfig(dbName);
            connectionString = cosmosConfig.connectionString;
            connectionOptions = cosmosConfig.connectionOptions;
            break;

        case 'LOCAL_MONGODB':
        default:
            // Local MongoDB configuration
            connectionString = buildMongoConnectionString(dbName, dbSecret);
            connectionOptions = {
                useNewUrlParser: true,
                useUnifiedTopology: true,
                useCreateIndex: true,
                useFindAndModify: false,
                ...JSON.parse(process.env.DB_CONNECTION_OPTIONS || '{"ssl":false}')
            };
            console.log(`Using Local MongoDB configuration for database: ${dbName}`);
            break;
    }

    return {
        connectionString,
        connectionOptions,
        platform: provider.toUpperCase()
    };
}

/**
 * Get CosmosDB connection configuration
 * @param {string} dbName - Database name
 * @returns {Promise<Object>} - { connectionString, connectionOptions }
 */
async function getCosmosDBConfig(dbName) {
    let cosmosHost, cosmosKey;

    if (KeyVaultConnector.isConfigured()) {
        // Azure production: Get connection string from Key Vault using managed identity
        console.log(`[CosmosDB] Retrieving connection string from Key Vault for database: ${dbName}`);
        const cosmosConnectionString = await KeyVaultConnector.getSecret('cosmos-db-connection-string');
        
        // Parse from connection string
        const parts = {};
        cosmosConnectionString.split(';').forEach(part => {
            const firstEquals = part.indexOf('=');
            if (firstEquals > 0) {
                const key = part.substring(0, firstEquals).trim();
                const value = part.substring(firstEquals + 1).trim();
                if (key && value) {
                    parts[key] = value;
                }
            }
        });

        if (!parts.AccountEndpoint || !parts.AccountKey) {
            throw new Error('Invalid CosmosDB connection string format');
        }

        cosmosHost = parts.AccountEndpoint.replace('https://', '').replace(':443/', '').replace(':10255/', '').replace('/', '');
        cosmosKey = parts.AccountKey;
    } else if (process.env.COSMOS_DB_CONNECTION_STRING) {
        // Parse from connection string
        const parts = {};
        process.env.COSMOS_DB_CONNECTION_STRING.split(';').forEach(part => {
            const firstEquals = part.indexOf('=');
            if (firstEquals > 0) {
                const key = part.substring(0, firstEquals).trim();
                const value = part.substring(firstEquals + 1).trim();
                if (key && value) {
                    parts[key] = value;
                }
            }
        });

        if (!parts.AccountEndpoint || !parts.AccountKey) {
            throw new Error('Invalid CosmosDB connection string format');
        }

        cosmosHost = parts.AccountEndpoint.replace('https://', '').replace(':443/', '').replace(':10255/', '').replace('/', '');
        cosmosKey = parts.AccountKey;
    } else if (process.env.COSMOS_DB_HOST && process.env.COSMOS_DB_KEY) {
        cosmosHost = process.env.COSMOS_DB_HOST.replace('https://', '').replace(':443/', '').replace(':10255/', '').replace('/', '');
        cosmosKey = process.env.COSMOS_DB_KEY;
    } else {
        throw new Error('CosmosDB configuration missing. Set COSMOS_DB_CONNECTION_STRING or COSMOS_DB_HOST + COSMOS_DB_KEY');
    }

    // Extract account name from host for username
    const accountName = cosmosHost.split('.')[0];

    // Build connection string with authentication
    // CosmosDB MongoDB API format: mongodb://accountname:<credentials>@accountname.documents.azure.com:10255/database?ssl=true&replicaSet=globaldb
    // Note: Credentials must be URL encoded, especially the == at the end
    const connectionString = `mongodb://${accountName}:${encodeURIComponent(cosmosKey)}@${cosmosHost}:10255/${dbName}?ssl=true&replicaSet=globaldb&maxIdleTimeMS=120000`;
    
    // Mongoose 5.x compatible options for CosmosDB
    const connectionOptions = {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        useCreateIndex: true,
        useFindAndModify: false,
        ssl: true,
        serverSelectionTimeoutMS: 30000,
        connectTimeoutMS: 30000,
        socketTimeoutMS: 45000,
        family: 4, // Use IPv4
        authSource: 'admin', // CosmosDB requires admin as auth source
        ...JSON.parse(process.env.COSMOS_DB_CONNECTION_OPTIONS || '{}')
    };

    return { connectionString, connectionOptions };
}

/**
 * Build MongoDB/DocumentDB connection string
 * @param {string} dbName - Database name
 * @param {Object} dbSecret - Database credentials
 * @returns {string} - MongoDB connection string
 */
function buildMongoConnectionString(dbName, dbSecret) {
    let authString = '';
    const dbUsername = dbSecret.username;
    const dbCredential = dbSecret.password;
    
    if (dbUsername && dbCredential) {
        authString = `${encodeURIComponent(dbUsername)}:${encodeURIComponent(dbCredential)}@`;
    }
    
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || '27017';
    
    return `mongodb://${authString}${host}:${port}/${dbName}`;
}

/**
 * Connect to database using Mongoose with platform-specific configuration
 * @param {Object} mongoose - Mongoose instance
 * @param {string} dbName - Database name
 * @returns {Promise<void>}
 */
async function connectToDatabase(mongoose, dbName) {
    try {
        const config = await getDatabaseConfig(dbName);
        
        await mongoose.connect(config.connectionString, config.connectionOptions);
        
        console.log(`Successfully connected to ${config.platform} database - ${dbName}`);
    } catch (err) {
        console.error(`Error connecting to database - ${dbName}`);
        console.error(err, err.stack);
        throw err; // Re-throw to allow caller to handle
    }
}

module.exports = {
    getDatabaseConfig,
    connectToDatabase,
    buildMongoConnectionString,
    getCosmosDBConfig
};
