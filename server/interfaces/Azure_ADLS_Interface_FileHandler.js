const { DataLakeServiceClient } = require('@azure/storage-file-datalake');
const { ManagedIdentityCredential, DefaultAzureCredential } = require('@azure/identity');

/** Update as needed **/

const defaultAccountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
const userAssignedClientId = process.env.AZURE_USER_ASSIGNED_MI_CLIENT_ID;

/** **************** **/

/**
 * Creates a DataLakeServiceClient using Managed Identity or Service Principal authentication.
 * 
 * @param {Object} azureCredentials - Optional Azure credentials object (storageAccountName only).
 * @returns {DataLakeServiceClient} - The DataLake service client instance.
 */
async function getDataLakeServiceClient(azureCredentials) {
    // Determine storage account name
    const accountName = azureCredentials?.storageAccountName || defaultAccountName;
    
    if (!accountName) {
        throw new Error('Azure Storage Account Name must be provided in credentials or AZURE_STORAGE_ACCOUNT_NAME environment variable');
    }

    const userAssignedClientId = process.env.AZURE_USER_ASSIGNED_MI_CLIENT_ID;
    
    let credential;
    if (userAssignedClientId) {
        // Production: Use User-Assigned Managed Identity ONLY (no fallback)
        console.log(`[ADLS] Using User-Assigned Managed Identity for storage account: ${accountName}`);
        credential = new ManagedIdentityCredential(userAssignedClientId);
    } else {
        // Local development: Use DefaultAzureCredential (tries service principal, CLI, etc.)
        console.log(`[ADLS] Using DefaultAzureCredential for local development: ${accountName}`);
        credential = new DefaultAzureCredential();
    }

    const datalakeServiceClient = new DataLakeServiceClient(
        `https://${accountName}.dfs.core.windows.net`,
        credential
    );

    return datalakeServiceClient;
}

/**
 * Lists objects (files) in an ADLS container based on the provided prefix.
 *
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} containerName - The name of the ADLS container.
 * @param {string} prefix - The prefix path of the objects to list.
 * @returns {Promise<string[]>} - A promise that resolves to an array of file paths.
 */
async function listObjects(azureCredentials, containerName, prefix) {
    try {
        // Ensure the container exists before attempting to list
        await ensureContainerExists(azureCredentials, containerName);
        
        const serviceClient = await getDataLakeServiceClient(azureCredentials);
        const fileSystemClient = serviceClient.getFileSystemClient(containerName);

        const objectKeys = [];

        // List all paths under the prefix
        for await (const path of fileSystemClient.listPaths({ path: prefix, recursive: true })) {
            // Only include files, not directories
            if (!path.isDirectory) {
                objectKeys.push(path.name);
            }
        }

        return objectKeys;
    } catch (err) {
        // If the path doesn't exist, return an empty array
        if (err.statusCode === 404 && err.code === 'PathNotFound') {
            console.log(`[ADLS] Path '${prefix}' does not exist. Returning empty list.`);
            return [];
        }
        console.error('Error listing objects from ADLS:', err);
        throw new Error(`Failed to list objects: ${err.message}`);
    }
}

/**
 * Lists directories in an ADLS container based on the provided prefix.
 *
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} containerName - The name of the ADLS container.
 * @param {string} prefix - The prefix path to list directories from.
 * @returns {Promise<string[]>} - A promise that resolves to an array of directory names.
 */
async function listDirectories(azureCredentials, containerName, prefix) {
    try {
        // Ensure the container exists before attempting to list
        await ensureContainerExists(azureCredentials, containerName);
        
        const serviceClient = await getDataLakeServiceClient(azureCredentials);
        const fileSystemClient = serviceClient.getFileSystemClient(containerName);

        const directories = new Set();

        // List paths under the prefix
        for await (const path of fileSystemClient.listPaths({ path: prefix, recursive: false })) {
            if (path.isDirectory) {
                // Extract the directory name from the full path
                const directory = path.name.replace(`${prefix}/`, '').split('/')[0];
                directories.add(directory);
            }
        }

        return Array.from(directories);
    } catch (err) {
        // If the path doesn't exist, return an empty array
        if (err.statusCode === 404 && err.code === 'PathNotFound') {
            console.log(`[ADLS] Path '${prefix}' does not exist. Returning empty list.`);
            return [];
        }
        console.error('Error listing directories from ADLS:', err);
        throw new Error(`Failed to list directories: ${err.message}`);
    }
}

/**
 * Ensures that the specified ADLS container (filesystem) exists.
 * Creates it if it doesn't exist.
 * 
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} containerName - The name of the ADLS container.
 * @returns {Promise<void>}
 */
async function ensureContainerExists(azureCredentials, containerName) {
    try {
        const serviceClient = await getDataLakeServiceClient(azureCredentials);
        const fileSystemClient = serviceClient.getFileSystemClient(containerName);
        
        // Check if the container exists
        const exists = await fileSystemClient.exists();
        
        if (!exists) {
            console.log(`[ADLS] Container '${containerName}' does not exist. Creating...`);
            await fileSystemClient.create();
            console.log(`[ADLS] Container '${containerName}' created successfully.`);
        }
    } catch (err) {
        console.error(`Error ensuring container exists: ${err.message}`);
        throw new Error(`Failed to ensure container exists: ${err.message}`);
    }
}

/**
 * Function to put (upload) a file to an ADLS container.
 * 
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} containerName - The name of the ADLS container.
 * @param {string} filePath - The path (key) of the file in the ADLS container.
 * @param {Buffer|string} fileContent - The content to be uploaded.
 * @param {string} [contentType] - The MIME type of the file. Defaults to 'application/octet-stream'.
 * @returns {Promise<void>} - A promise that resolves when the file is successfully uploaded.
 * @throws Will throw an error if the file cannot be uploaded.
 */
async function putObject(azureCredentials, containerName, filePath, fileContent, contentType = 'application/octet-stream') {
    try {
        // Ensure the container exists before attempting upload
        await ensureContainerExists(azureCredentials, containerName);
        
        const serviceClient = await getDataLakeServiceClient(azureCredentials);
        const fileSystemClient = serviceClient.getFileSystemClient(containerName);
        const fileClient = fileSystemClient.getFileClient(filePath);

        // Convert string content to buffer if needed
        const buffer = Buffer.isBuffer(fileContent) ? fileContent : Buffer.from(fileContent);

        // Upload the file
        await fileClient.upload(buffer, buffer.length, {
            metadata: {
                contentType: contentType
            }
        });

    } catch (err) {
        throw new Error(`Failed to upload object: ${err.message}`);
    }
}

/**
 * Function to get (download) a file from an ADLS container and return its content as a string or buffer.
 * 
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} containerName - The name of the ADLS container.
 * @param {string} filePath - The path (key) of the file in the ADLS container.
 * @param {boolean} asString - Flag indicating if the result should be returned as a string (default is false, returning as buffer).
 * @returns {Promise<string|Buffer>} - A promise that resolves to the file content as a string or buffer.
 * @throws Will throw an error if the file cannot be retrieved.
 */
async function getObject(azureCredentials, containerName, filePath, asString = false) {
    try {
        const serviceClient = await getDataLakeServiceClient(azureCredentials);
        const fileSystemClient = serviceClient.getFileSystemClient(containerName);
        const fileClient = fileSystemClient.getFileClient(filePath);

        // Download the file
        const downloadResponse = await fileClient.read();
        
        // Read the stream into a buffer
        const chunks = [];
        for await (const chunk of downloadResponse.readableStreamBody) {
            chunks.push(chunk);
        }
        const fileContent = Buffer.concat(chunks);

        return asString ? fileContent.toString() : fileContent;
        
    } catch (err) {
        throw new Error(`Failed to retrieve object: ${err.message}`);
    }
}

/**
 * Deletes a file from an ADLS container.
 *
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} containerName - The name of the ADLS container.
 * @param {string} filePath - The path of the file to delete.
 */
async function deleteObject(azureCredentials, containerName, filePath) {
    try {
        const serviceClient = await getDataLakeServiceClient(azureCredentials);
        const fileSystemClient = serviceClient.getFileSystemClient(containerName);
        const fileClient = fileSystemClient.getFileClient(filePath);

        await fileClient.delete();

    } catch (err) {
        throw new Error(`Failed to delete object: ${err.message}`);
    }
}

/**
 * Function to duplicate a file from one ADLS location to another.
 * Can copy within the same container or across different containers.
 * 
 * @param {Object} azureCredentials - Optional Azure credentials object.
 * @param {string} sourceContainerName - The name of the source ADLS container.
 * @param {string} sourceFilePath - The path of the source file.
 * @param {string} targetContainerName - The name of the target ADLS container.
 * @param {string} targetFilePath - The path where the file should be copied.
 */
async function duplicateObject(azureCredentials, sourceContainerName, sourceFilePath, targetContainerName, targetFilePath) {
    try {
        // Read the source file
        const fileContent = await getObject(azureCredentials, sourceContainerName, sourceFilePath);

        // Write to the target location
        await putObject(azureCredentials, targetContainerName, targetFilePath, fileContent);
        
    } catch (err) {
        throw new Error(`Failed to duplicate object: ${err.message}`);
    }
}

/**
 * Helper function to convert a Readable stream to a buffer.
 * @param {Readable} stream - The Readable stream to convert.
 * @returns {Promise<Buffer>} - A promise that resolves to a buffer containing the stream's contents.
 */
function streamToBuffer(stream) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        stream.on('data', (chunk) => chunks.push(chunk instanceof Buffer ? chunk : Buffer.from(chunk)));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
}

module.exports = {
    listObjects,
    listDirectories,
    putObject,
    getObject,
    deleteObject,
    duplicateObject,
    ensureContainerExists
};
