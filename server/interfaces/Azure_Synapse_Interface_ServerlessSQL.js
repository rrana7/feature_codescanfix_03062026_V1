// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const sql = require('mssql');

const REQUEST_TIMEOUT_MS = 300000;  // 5 minutes
const POOL_MAX_CONNECTIONS = 10;
const POOL_MIN_CONNECTIONS = 0;
const POOL_IDLE_TIMEOUT_MS = 30000;

/**
 * Queries a table in Azure Synapse Serverless SQL Pool
 * @param {Object} azureCredentials - Optional Azure credentials object
 * @param {string} azureCredentials.username - SQL username (optional if using Azure AD)
 * @param {string} azureCredentials.secret - SQL auth value (optional if using Azure AD)
 * @param {string} azureCredentials.clientId - Azure AD client ID (for service principal auth)
 * @param {string} azureCredentials.clientSecret - Azure AD client key (for service principal auth)
 * @param {string} azureCredentials.tenantId - Azure AD tenant ID (for service principal auth)
 * @param {string} endpoint - Synapse serverless SQL endpoint (e.g., workspace-ondemand.sql.azuresynapse.net)
 * @param {string} database - Database name
 * @param {string} query - SQL query to execute
 * @returns {Promise<Array>} Query results as array of objects
 * @throws {Error} If query fails
 */
async function querySynapseTable(azureCredentials, endpoint, database, query) {
    // Compile Synapse configuration
    const sqlConfig = buildConnectionConfig(endpoint, database);
    
    // Configure authentication
    configureAuthentication(sqlConfig, azureCredentials);
    
    // Create Synapse client instance
    let pool;
    
    try {
        // Create connection pool
        pool = await sql.connect(sqlConfig);
        
        // Execute query
        const result = await executeQuery(pool, query);
        
        // Return recordset (array of objects)
        return result.recordset || [];
        
    } catch (error) {
        throw new Error(`Failed to query Synapse table: ${error.message}`);
    } finally {
        // Close connection pool
        await closeConnection(pool);
    }
}

/**
 * Builds SQL Server connection configuration
 * @private
 * @param {string} endpoint - Synapse serverless SQL endpoint
 * @param {string} database - Database name
 * @returns {Object} SQL Server connection configuration
 */
function buildConnectionConfig(endpoint, database) {
    return {
        server: endpoint,
        database: database,
        options: {
            encrypt: true,
            trustServerCertificate: false,
            enableArithAbort: true,
            requestTimeout: REQUEST_TIMEOUT_MS
        },
        pool: {
            max: POOL_MAX_CONNECTIONS,
            min: POOL_MIN_CONNECTIONS,
            idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS
        }
    };
}

/**
 * Configures authentication for SQL Server connection
 * @private
 * @param {Object} sqlConfig - SQL Server configuration object to modify
 * @param {Object} credentials - Azure credentials object
 * @throws {Error} If credentials format is invalid
 */
function configureAuthentication(sqlConfig, credentials) {
    if (!credentials) {
        // Azure AD Default (Managed Identity or Azure CLI)
        sqlConfig.authentication = {
            type: 'azure-active-directory-default'
        };
        return;
    }
    
    if (credentials.username && credentials.password) {
        // SQL Authentication
        sqlConfig.user = credentials.username;
        sqlConfig.password = credentials.password;
        sqlConfig.authentication = {
            type: 'default'
        };
    } else if (credentials.clientId && credentials.clientSecret && credentials.tenantId) {
        // Azure AD Service Principal Authentication
        sqlConfig.authentication = {
            type: 'azure-active-directory-service-principal-secret',
            options: {
                clientId: credentials.clientId,
                clientSecret: credentials.clientSecret,
                tenantId: credentials.tenantId
            }
        };
    } else {
        throw new Error('Invalid credentials format. Provide either username/password or Azure AD service principal credentials');
    }
}

/**
 * Executes a SQL query
 * @private
 * @param {Object} pool - SQL Server connection pool
 * @param {string} query - SQL query to execute
 * @returns {Promise<Object>} Query result
 */
async function executeQuery(pool, query) {
    return await pool.request().query(query);
}

/**
 * Closes SQL Server connection pool
 * @private
 * @param {Object} pool - SQL Server connection pool
 */
async function closeConnection(pool) {
    if (pool) {
        try {
            await pool.close();
        } catch (closeError) {
            console.error('[Azure Synapse] Error closing connection:', closeError.message);
        }
    }
}

/**
 * Initializes Synapse Serverless database with required objects for CETAS
 * @param {Object} azureCredentials - Azure credentials object
 * @param {string} endpoint - Synapse serverless SQL endpoint
 * @param {string} database - Database name
 * @param {string} storageAccount - Azure storage account name
 * @param {string} container - ADLS container name
 * @returns {Promise<void>}
 * @throws {Error} If initialization fails
 */
async function initializeSynapseObjects(azureCredentials, endpoint, database, storageAccount, container) {
    // Get service principal credentials for ADLS access
    const clientId = azureCredentials?.clientId || process.env.AZURE_SYNAPSE_CLIENT_ID;
    const clientSecret = azureCredentials?.clientSecret || process.env.AZURE_SYNAPSE_CLIENT_SECRET;
    const tenantId = azureCredentials?.tenantId || process.env.AZURE_SYNAPSE_TENANT_ID;
    
    if (!clientId || !clientSecret || !tenantId) {
        throw new Error('Service principal credentials required for ADLS access');
    }
    
    // Format IDENTITY for OAuth2 service principal authentication
    const credentialIdentity = `${clientId}@https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
    
    // SQL statements to execute (create only if not exists - more efficient and avoids conflicts)
    const statements = [
        // Create database-scoped credential for ADLS access (if not exists)
        `IF NOT EXISTS (SELECT * FROM sys.database_scoped_credentials WHERE name = 'SynapseCredential')
BEGIN
    CREATE DATABASE SCOPED CREDENTIAL [SynapseCredential]
    WITH IDENTITY = '${credentialIdentity}',
    SECRET = '${clientSecret}';
END`,
        
        // Create external data source (if not exists)
        `IF NOT EXISTS (SELECT * FROM sys.external_data_sources WHERE name = 'SynapseDataSource')
BEGIN
    CREATE EXTERNAL DATA SOURCE [SynapseDataSource]
    WITH (
        LOCATION = 'https://${storageAccount}.dfs.core.windows.net/${container}/',
        CREDENTIAL = [SynapseCredential]
    );
END`,
        
        // Create external file format for Parquet (if not exists)
        `IF NOT EXISTS (SELECT * FROM sys.external_file_formats WHERE name = 'ParquetFormat')
BEGIN
    CREATE EXTERNAL FILE FORMAT [ParquetFormat]
    WITH (
        FORMAT_TYPE = PARQUET,
        DATA_COMPRESSION = 'org.apache.hadoop.io.compress.SnappyCodec'
    );
END`
    ];
    
    try {
        // Execute each statement separately
        for (const stmt of statements) {
            await querySynapseTable(azureCredentials, endpoint, database, stmt);
        }
    } catch (error) {
        throw new Error(`Failed to initialize Synapse objects: ${error.message}`);
    }
}

module.exports = {
    querySynapseTable,
    initializeSynapseObjects
};
