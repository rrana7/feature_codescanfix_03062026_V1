// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const odbc = require('odbc');
const fs = require('fs');
const path = require('path');
const os = require('os');
const axios = require('axios');
const { ClientSecretCredential } = require('@azure/identity');
const { DataLakeServiceClient } = require('@azure/storage-file-datalake');
const parquet = require('@dsnp/parquetjs');

/**
 * Queries a table in Azure Fabric Lakehouse
 * @param {Object} azureCredentials - Optional Azure credentials object
 * @param {string} azureCredentials.clientId - Azure AD client ID (for service principal auth)
 * @param {string} azureCredentials.clientSecret - Azure AD client key (for service principal auth)
 * @param {string} azureCredentials.tenantId - Azure AD tenant ID (for service principal auth)
 * @param {string} endpoint - Fabric Lakehouse SQL endpoint (e.g., workspace-id.datawarehouse.fabric.microsoft.com)
 * @param {string} database - Database name
 * @param {string} query - SQL query to execute
 * @returns {Promise<Array>} Query results as array of objects
 * @throws {Error} If query fails
 */
async function queryFabricLakehouse(azureCredentials, endpoint, database, query) {
    let connection;
    
    try {
        // Build connection string
        const connectionString = buildConnectionString(endpoint, database, azureCredentials);
        
        // Connect to Fabric Lakehouse
        connection = await odbc.connect(connectionString);
        
        // Execute query
        const result = await connection.query(query);
        
        // Convert BigInt values to strings for JSON serialization
        return convertBigIntToString(result);
        
    } catch (error) {
        console.log('[Fabric] Query failed:', query);
        console.log('[Fabric] Error:', error.message);
        
        // Extract detailed ODBC error if available
        let errorMessage = error.message;
        if (error.odbcErrors && error.odbcErrors.length > 0) {
            errorMessage = error.odbcErrors[0].message || errorMessage;
        }
        
        throw new Error(`Failed to query Fabric Lakehouse: ${errorMessage}`);
    } finally {
        // Close connection
        if (connection) {
            try {
                await connection.close();
            } catch (closeError) {
                console.error('Error closing Fabric Lakehouse connection:', closeError.message);
            }
        }
    }
}

/**
 * Writes data to Azure Fabric Lakehouse table
 * Note: Uses file-based ingestion (upload to OneLake + load via Fabric API)
 * @param {Object} azureCredentials - Azure credentials object
 * @param {string} endpoint - Fabric Lakehouse SQL endpoint (not used, kept for compatibility)
 * @param {string} database - Optional lakehouse name override (falls back to AZURE_FABRIC_LAKEHOUSE_NAME env)
 * @param {string} targetTable - Target table path (e.g., 'bronze/customers' or 'customers')
 * @param {Array} data - Array of objects to insert
 * @param {boolean} truncate - Whether to overwrite the table (default: false)
 * @returns {Promise<void>}
 * @throws {Error} If write fails
 */
async function writeFabricLakehouse(azureCredentials, endpoint, database, targetTable, data, truncate = false) {
    let tempFilePath = null;
    
    try {
        if (!data || data.length === 0) {
            console.log('[Fabric] No data to write');
            return;
        }

        // Step 1: Convert data to Parquet and save to temp file
        tempFilePath = path.join(os.tmpdir(), `fabric_ingest_${Date.now()}.parquet`);
        await writeParquetFile(tempFilePath, data);
        
        console.log(`[Fabric] Created temp Parquet file: ${tempFilePath} (${data.length} rows)`);

        // Step 2: Get workspace and lakehouse IDs from environment
        const workspaceId = process.env.AZURE_FABRIC_WORKSPACE_ID;
        const lakehouseId = process.env.AZURE_FABRIC_LAKEHOUSE_ID;
        const workspaceName = process.env.AZURE_FABRIC_WORKSPACE_NAME || workspaceId;
        // Use database parameter as lakehouse name override, fall back to env
        const lakehouseName = database || process.env.AZURE_FABRIC_LAKEHOUSE_NAME || lakehouseId;

        if (!workspaceId || !lakehouseId) {
            throw new Error('Missing AZURE_FABRIC_WORKSPACE_ID or AZURE_FABRIC_LAKEHOUSE_ID in environment');
        }

        console.log(`[Fabric] Using workspace: ${workspaceName} (ID: ${workspaceId})`);
        console.log(`[Fabric] Using lakehouse: ${lakehouseName} (ID: ${lakehouseId})`);

        // Step 3: Parse targetTable to extract folder path and table name
        // targetTable can be "folder/subfolder/tablename" or just "tablename"
        const pathParts = targetTable.split('/');
        const tableName = pathParts[pathParts.length - 1]; // Last part is table name
        const folderPath = pathParts.length > 1 ? pathParts.slice(0, -1).join('/') : targetTable;
        
        console.log(`[Fabric] Writing to folder: ${folderPath}, table: ${tableName}`);

        // Step 4: Ingest data to Lakehouse
        const mode = truncate ? 'overwrite' : 'append';
        await ingestDataToLakehouse(
            azureCredentials,
            workspaceId,
            workspaceName,
            lakehouseId,
            lakehouseName,
            tableName,
            tempFilePath,
            {
                mode: mode,
                format: 'Parquet',  // Fabric API format value
                remoteDirectory: folderPath
            }
        );

        console.log(`[Fabric] Successfully wrote ${data.length} rows to ${folderPath}/${tableName}`);

    } catch (error) {
        throw new Error(`Failed to write to Fabric Lakehouse: ${error.message}`);
    } finally {
        // Clean up temp file
        if (tempFilePath && fs.existsSync(tempFilePath)) {
            try {
                fs.unlinkSync(tempFilePath);
                console.log(`[Fabric] Cleaned up temp file: ${tempFilePath}`);
            } catch (cleanupError) {
                console.error(`[Fabric] Failed to cleanup temp file: ${cleanupError.message}`);
            }
        }
    }
}

/**
 * Writes data to Parquet file with sanitized column names
 * @private
 * @param {string} filePath - Path to write Parquet file
 * @param {Array} data - Array of objects to write
 * @returns {Promise<void>}
 */
async function writeParquetFile(filePath, data) {
    if (!data || data.length === 0) {
        throw new Error('No data to write to Parquet file');
    }

    // Sanitize column names and build mapping from first row
    const columnMapping = buildColumnMapping(Object.keys(data[0]));
    
    // Apply sanitized column names to all rows
    const sanitizedData = data.map(row => {
        const sanitizedRow = {};
        for (const [key, value] of Object.entries(row)) {
            sanitizedRow[columnMapping[key]] = value;
        }
        return sanitizedRow;
    });

    // Create Parquet schema and write file
    const schema = new parquet.ParquetSchema(inferParquetSchema(sanitizedData[0]));
    const writer = await parquet.ParquetWriter.openFile(schema, filePath);
    
    for (const row of sanitizedData) {
        await writer.appendRow(row);
    }
    
    await writer.close();
    console.log(`[Fabric] Parquet file created with ${Object.keys(columnMapping).length} columns, ${data.length} rows`);
}

/**
 * Builds column name mapping with sanitization for Fabric Lakehouse
 * Rules: Only alphanumeric and underscore, max 128 chars, no spaces, must start with letter/underscore
 * @private
 * @param {Array<string>} columnNames - Original column names
 * @returns {Object} Mapping from original to sanitized column names
 */
function buildColumnMapping(columnNames) {
    const mapping = {};
    const usedNames = new Set();
    
    for (const original of columnNames) {
        // Sanitize: replace invalid chars, trim to 128 chars
        let sanitized = original
            .replace(/\s+/g, '_')
            .replace(/[^a-zA-Z0-9_]/g, '_')
            .replace(/_{2,}/g, '_')
            .replace(/^_+|_+$/g, '')
            .substring(0, 128);
        
        // Ensure valid name
        if (!sanitized || /^[0-9]/.test(sanitized)) {
            sanitized = '_' + (sanitized || 'col');
        }
        
        // Handle duplicates with counter suffix
        let finalName = sanitized;
        let counter = 1;
        while (usedNames.has(finalName)) {
            const suffix = `_${counter++}`;
            finalName = sanitized.substring(0, 128 - suffix.length) + suffix;
        }
        
        usedNames.add(finalName);
        mapping[original] = finalName;
        
        if (original !== finalName) {
            console.log(`[Fabric] Column renamed: "${original}" -> "${finalName}"`);
        }
    }
    
    return mapping;
}

/**
 * Infers Parquet schema from a sample object
 * @private
 * @param {Object} sampleRow - Sample row to infer schema from
 * @returns {Object} Parquet schema definition
 */
function inferParquetSchema(sampleRow) {
    const schema = {};
    
    for (const [key, value] of Object.entries(sampleRow)) {
        if (value === null || value === undefined) {
            schema[key] = { type: 'UTF8', optional: true };
        } else if (typeof value === 'number') {
            if (Number.isInteger(value)) {
                schema[key] = { type: 'INT64', optional: true };
            } else {
                schema[key] = { type: 'DOUBLE', optional: true };
            }
        } else if (typeof value === 'boolean') {
            schema[key] = { type: 'BOOLEAN', optional: true };
        } else if (value instanceof Date) {
            schema[key] = { type: 'TIMESTAMP_MILLIS', optional: true };
        } else {
            schema[key] = { type: 'UTF8', optional: true };
        }
    }
    
    return schema;
}

/**
 * Builds ODBC connection string for Fabric Lakehouse
 * @private
 * @param {string} endpoint - Fabric Lakehouse SQL endpoint
 * @param {string} database - Database name
 * @param {Object} credentials - Azure credentials object
 * @returns {string} ODBC connection string
 */
function buildConnectionString(endpoint, database, credentials) {
    // Base connection string components
    const components = [
        'Driver={ODBC Driver 18 for SQL Server}',
        `Server=${endpoint}`,
        `Database=${database}`,
        'Encrypt=yes',
        'TrustServerCertificate=no',
        'HostNameInCertificate=*.datawarehouse.fabric.microsoft.com'
    ];
    
    // Add authentication based on credentials
    if (credentials && credentials.clientId && credentials.clientSecret && credentials.tenantId) {
        // Service Principal authentication
        components.push('Authentication=ActiveDirectoryServicePrincipal');
        components.push(`UID=${credentials.clientId}`);
        components.push(`PWD=${credentials.clientSecret}`);
        components.push(`Authority Id=${credentials.tenantId}`);
    }
    
    return components.join(';') + ';';
}

/**
 * Converts BigInt values to strings for JSON serialization
 * @private
 * @param {Array} data - Array of objects that may contain BigInt values
 * @returns {Array} Array with BigInt values converted to strings
 */
function convertBigIntToString(data) {
    return data.map(row => {
        const convertedRow = {};
        for (const [key, value] of Object.entries(row)) {
            if (typeof value === 'bigint') {
                convertedRow[key] = value.toString();
            } else {
                convertedRow[key] = value;
            }
        }
        return convertedRow;
    });
}

/**
 * Uploads a file to OneLake Files directory
 * @private
 * @param {Object} azureCredentials - Azure credentials object
 * @param {string} workspaceNameOrId - Fabric workspace name or ID
 * @param {string} lakehouseNameOrId - Lakehouse name or ID
 * @param {string} localFilePath - Path to local file to upload
 * @param {string} remoteDirectory - Remote directory path in Files
 * @returns {Promise<Object>} Upload result with fileName and remotePath
 * @throws {Error} If upload fails
 */
async function uploadToOneLake(azureCredentials, workspaceNameOrId, lakehouseNameOrId, localFilePath, remoteDirectory = 'ingest') {
    try {
        if (!azureCredentials?.clientId || !azureCredentials?.clientSecret || !azureCredentials?.tenantId) {
            throw new Error('Missing required Azure credentials (clientId, clientSecret, tenantId)');
        }

        const credential = new ClientSecretCredential(
            azureCredentials.tenantId,
            azureCredentials.clientId,
            azureCredentials.clientSecret
        );

        // OneLake uses ADLS-compatible DFS endpoint
        const oneLakeAccountUrl = 'https://onelake.dfs.fabric.microsoft.com';
        const serviceClient = new DataLakeServiceClient(oneLakeAccountUrl, credential);

        // Get filesystem client for workspace (use GUID or name directly)
        const fsClient = serviceClient.getFileSystemClient(workspaceNameOrId);

        const fileName = path.basename(localFilePath);
        
        // Build lakehouse path - use .Lakehouse extension (capital L)
        // Format: <lakehouseName>.Lakehouse/Files/<directory>/<filename>
        let lakehousePath;
        if (lakehouseNameOrId.endsWith('.Lakehouse') || lakehouseNameOrId.endsWith('.lakehouse')) {
            lakehousePath = lakehouseNameOrId;
        } else {
            // Add .Lakehouse extension (required for both GUIDs and names)
            lakehousePath = `${lakehouseNameOrId}.Lakehouse`;
        }
        
        const remotePath = `${lakehousePath}/Files/${remoteDirectory}/${fileName}`;

        console.log(`[Fabric] Uploading to workspace: ${workspaceNameOrId}, path: ${remotePath}`);

        // Ensure directory exists
        const dirPath = path.posix.dirname(remotePath);
        const dirClient = fsClient.getDirectoryClient(dirPath);
        await dirClient.createIfNotExists();

        // Upload file
        const fileClient = fsClient.getFileClient(remotePath);
        const fileData = fs.readFileSync(localFilePath);
        
        await fileClient.create(true);
        await fileClient.append(fileData, 0, fileData.length);
        await fileClient.flush(fileData.length);

        console.log(`[Fabric] File uploaded to OneLake: ${remotePath}`);
        return { fileName, remotePath };

    } catch (error) {
        throw new Error(`Failed to upload to OneLake: ${error.message}`);
    }
}

/**
 * Gets Fabric API access token
 * @private
 * @param {Object} azureCredentials - Azure credentials object
 * @returns {Promise<string>} Access token
 */
async function getFabricToken(azureCredentials) {
    const credential = new ClientSecretCredential(
        azureCredentials.tenantId,
        azureCredentials.clientId,
        azureCredentials.clientSecret
    );
    
    const token = await credential.getToken('https://api.fabric.microsoft.com/.default');
    return token.token;
}

/**
 * Triggers load operation from Files to Lakehouse table
 * @private
 * @param {Object} azureCredentials - Azure credentials object
 * @param {string} workspaceId - Fabric workspace ID (GUID)
 * @param {string} lakehouseId - Lakehouse ID (GUID)
 * @param {string} tableName - Target table name
 * @param {string} remotePath - Path in OneLake
 * @param {Object} options - Load options
 * @returns {Promise<string>} Operation polling URL
 * @throws {Error} If load operation fails to start
 */
async function loadToLakehouseTable(azureCredentials, workspaceId, lakehouseId, tableName, remotePath, options = {}) {
    try {
        const token = await getFabricToken(azureCredentials);

        // Default options
        const mode = options.mode || 'overwrite';
        const format = options.format || 'CSV';
        const header = options.header !== undefined ? options.header : true;
        const delimiter = options.delimiter || ',';

        // Remove lakehouse prefix from path if present (API expects 'Files/...' not 'lakehouse.Lakehouse/Files/...')
        let relativePath = remotePath;
        if (relativePath.includes('.Lakehouse/')) {
            relativePath = relativePath.split('.Lakehouse/')[1];
        } else if (relativePath.includes('.lakehouse/')) {
            relativePath = relativePath.split('.lakehouse/')[1];
        }

        console.log(`[Fabric] Load API - Workspace: ${workspaceId}, Lakehouse: ${lakehouseId}, Table: ${tableName}, Path: ${relativePath}`);

        // Build load request
        const url = `https://api.fabric.microsoft.com/v1/workspaces/${workspaceId}/lakehouses/${lakehouseId}/tables/${encodeURIComponent(tableName)}/load`;
        
        const requestBody = {
            relativePath: relativePath,
            pathType: 'File',
            mode: mode,
            formatOptions: {
                format: format
            }
        };

        // Add format-specific options
        if (format === 'CSV') {
            requestBody.formatOptions.header = header.toString();
            requestBody.formatOptions.delimiter = delimiter;
        }

        console.log(`[Fabric] Starting load to table: ${tableName}`);
        
        const response = await axios.post(url, requestBody, {
            headers: { 
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        // Get operation polling URL from Location header
        const operationUrl = response.headers['location'] || response.headers['Location'];
        if (!operationUrl) {
            throw new Error('Missing operation Location header in response');
        }

        console.log(`[Fabric] Load operation started. Polling URL: ${operationUrl}`);
        return operationUrl;

    } catch (error) {
        if (error.response) {
            throw new Error(`Failed to start load operation: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
        }
        throw new Error(`Failed to start load operation: ${error.message}`);
    }
}

/**
 * Polls Fabric load operation until completion
 * @param {Object} azureCredentials - Azure credentials object
 * @param {string} operationUrl - Operation polling URL from load operation
 * @param {number} pollIntervalMs - Polling interval in milliseconds (default: 5000)
 * @private
 * @param {number} maxPollCount - Maximum number of poll attempts (default: 120)
 * @returns {Promise<Object>} Operation result
 * @throws {Error} If operation fails or times out
 */
async function pollLoadOperation(azureCredentials, operationUrl, pollIntervalMs = 5000, maxPollCount = 120) {
    try {
        const token = await getFabricToken(azureCredentials);

        for (let i = 0; i < maxPollCount; i++) {
            const response = await axios.get(operationUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            // Debug: log full response to see actual structure
            if (i === 0) {
                console.log(`[Fabric] First poll response structure:`, JSON.stringify(response.data, null, 2));
            }

            // Try both uppercase and lowercase property names for compatibility
            const status = response.data?.status || response.data?.Status;
            const percentComplete = response.data?.percentComplete || response.data?.PercentComplete || 0;

            console.log(`[Fabric] Load operation status: ${status}, Progress: ${percentComplete}%`);

            // Status can be numeric (1=NotStarted, 2=Running, 3=Succeeded, 4=Failed)
            // or string ("NotStarted", "Running", "Succeeded", "Failed")
            const isCompleted = status === 3 || status === 'Succeeded' || status === 'succeeded';
            const isFailed = status === 4 || status === 'Failed' || status === 'failed';
            
            if (isCompleted) {
                console.log('[Fabric] Load operation completed successfully');
                return response.data;
            }

            if (isFailed) {
                const errorMsg = response.data?.error || response.data?.Error 
                    ? JSON.stringify(response.data?.error || response.data?.Error) 
                    : 'Unknown error';
                throw new Error(`Load operation failed: ${errorMsg}`);
            }

            // Wait before next poll
            await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
        }

        throw new Error(`Load operation timed out after ${maxPollCount} attempts`);

    } catch (error) {
        if (error.response) {
            throw new Error(`Failed to poll operation: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
        }
        throw new Error(`Failed to poll operation: ${error.message}`);
    }
}

/**
 * Inrivate
 * @param {Object} azureCredentials - Azure credentials object
 * @param {string} workspaceId - Fabric workspace ID (GUID)
 * @param {string} workspaceNameOrId - Fabric workspace name or ID
 * @param {string} lakehouseId - Lakehouse ID (GUID)
 * @param {string} lakehouseNameOrId - Lakehouse name or ID
 * @param {string} tableName - Target table name
 * @param {string} localFilePath - Path to local file to ingest
 * @param {Object} options - Ingestion optionsrue)
 * @param {string} options.delimiter - CSV delimiter (default: ',')
 * @returns {Promise<Object>} Ingestion result
 * @throws {Error} If ingestion fails
 */
async function ingestDataToLakehouse(azureCredentials, workspaceId, workspaceNameOrId, lakehouseId, lakehouseNameOrId, tableName, localFilePath, options = {}) {
    try {
        console.log(`[Fabric] Starting data ingestion for table: ${tableName}`);

        // Step 1: Upload file to OneLake
        const remoteDirectory = options.remoteDirectory || 'ingest';
        const uploadResult = await uploadToOneLake(
            azureCredentials,
            workspaceNameOrId,
            lakehouseNameOrId,
            localFilePath,
            remoteDirectory
        );

        // Step 2: Trigger load operation
        const operationUrl = await loadToLakehouseTable(
            azureCredentials,
            workspaceId,
            lakehouseId,
            tableName,
            uploadResult.remotePath,
            options
        );

        // Step 3: Poll until completion
        const result = await pollLoadOperation(azureCredentials, operationUrl);

        console.log(`[Fabric] Data ingestion completed for table: ${tableName}`);
        return {
            success: true,
            tableName: tableName,
            uploadedFile: uploadResult.remotePath,
            operationResult: result
        };

    } catch (error) {
        throw new Error(`Failed to ingest data to Lakehouse: ${error.message}`);
    }
}

module.exports = {
    queryFabricLakehouse,
    writeFabricLakehouse
};