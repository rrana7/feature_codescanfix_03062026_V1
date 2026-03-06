const fs = require('fs');
const { getObject, putObject, deleteObject, listObjects } = require('./Azure_ADLS_Interface_FileHandler.js');

// Name of container to store file data
const containerName = process.env.ADLS_FILESTORE_CONTAINER_NAME;

// Prefix for data store storage
const datastorePrefix = process.env.ADLS_DATA_STORE_PREFIX || 'datastore';

/**
 * Validates and sanitizes a file path to ensure it is within the specified ADLS container and prefix.
 *
 * @param {string} filePath - The file path to validate and sanitize.
 * @param {string} allowedPrefix - The allowed prefix for validation.
 * @returns {string} - The sanitized file path.
 * @throws Will throw an error if the file path is invalid or attempts to access outside the allowed paths.
 */
function validateAndSanitizeFilePath(filePath, allowedPrefix) {
    // Ensure the file path starts with the allowed prefix
    if (!filePath.startsWith(allowedPrefix)) {
        console.error(`[DataStore] Validation failed - Path does not start with prefix: ${allowedPrefix}`);
        console.error(`[DataStore] Attempted path: ${filePath}`);
        throw new Error('Invalid file path. Path must be within the specified ADLS container and prefix.');
    }

    // Sanitize the file path to prevent path traversal attempts
    const sanitizedPath = filePath.replace(/\.\./g, '');

    console.log(`[DataStore] Path validation successful: ${sanitizedPath}`);
    return sanitizedPath;
}

/**
 * Helper function to determine the content type based on the file extension.
 *
 * @param {string} fileName - The name of the file.
 * @returns {string} - The content type.
 */
function getContentType(fileName) {
    const extension = fileName.split('.').pop().toLowerCase();

    switch (extension) {
        case 'csv':
            return 'text/csv';
        case 'dat':
            return 'application/octet-stream';
        case 'json':
            return 'application/json';
        case 'parquet':
            return 'application/octet-stream';
        case 'xml':
            return 'application/xml';
        case 'pdf':
            return 'application/pdf';
        case 'txt':
            return 'text/plain';
        case 'xlsx':
        case 'xls':
            return 'application/vnd.ms-excel';
        case 'docx':
            return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        case 'doc':
            return 'application/msword';
        default:
            return 'application/octet-stream';
    }
}

/**
 * Creates a file in a data store in the ADLS container.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file.
 * @param {string} sourcePath - The source path of the file to upload.
 * @returns {Promise<string>} - The ADLS URI (abfss://container@account.dfs.core.windows.net/path) where the file was uploaded.
 */
async function createFile(projectName, projectVersion, storeName, fileName, sourcePath) {
    try {
        // Data store path: datastore/{projectName}/{projectVersion}/{storeName}/{fileName}
        const adlsFilePath = `${datastorePrefix}/${projectName}/${projectVersion}/${storeName}/${fileName}`;

        // Validate and sanitize the ADLS file path
        const sanitizedFilePath = validateAndSanitizeFilePath(adlsFilePath, datastorePrefix);

        // Read the file from the source path
        const fileContent = fs.readFileSync(sourcePath);

        // Determine the content type based on the file extension
        const contentType = getContentType(fileName);

        // Upload the file to ADLS
        await putObject(null, containerName, sanitizedFilePath, fileContent, contentType);

        // Return the full ADLS URI (abfss format for Spark compatibility)
        const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
        return `abfss://${containerName}@${accountName}.dfs.core.windows.net/${sanitizedFilePath}`;

    } catch (err) {
        console.error(`Error creating data store file in ADLS: ${err.message}`);
        throw new Error(`Failed to create data store file: ${err.message}`);
    }
}

/**
 * Reads a file from a data store in the ADLS container.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file to read.
 * @returns {Promise<Buffer>} - The contents of the file as a buffer.
 */
async function readFile(projectName, projectVersion, storeName, fileName) {
    let adlsFilePath = '';
    try {
        // Data store path: datastore/{projectName}/{projectVersion}/{storeName}/{fileName}
        adlsFilePath = `${datastorePrefix}/${projectName}/${projectVersion}/${storeName}/${fileName}`;

        console.log(`[DataStore] Attempting to read file from ADLS path: ${adlsFilePath}`);

        // Validate and sanitize the ADLS file path
        const sanitizedFilePath = validateAndSanitizeFilePath(adlsFilePath, datastorePrefix);

        const fileContent = await getObject(null, containerName, sanitizedFilePath);
        return fileContent;

    } catch (err) {
        console.error(`Error reading data store file from ADLS: ${err.message}`);
        console.error(`Failed ADLS path was: ${adlsFilePath}`);
        throw new Error(`Failed to read data store file: ${err.message}`);
    }
}

/**
 * Deletes files or directories from a data store in the ADLS container.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} storeName - The name of the data store (optional).
 * @param {string} fileName - The name of the file to delete (optional).
 */
async function deleteFiles(projectName, projectVersion, storeName = '', fileName = '') {
    try {
        // Data store path: datastore/{projectName}/{projectVersion}/{storeName}/{fileName}
        let adlsPrefix = `${datastorePrefix}/${projectName}/${projectVersion}`;
        
        if (storeName) {
            adlsPrefix += `/${storeName}`;
            if (fileName) {
                adlsPrefix += `/${fileName}`;
            }
        }

        // Validate and sanitize the ADLS prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(adlsPrefix, datastorePrefix);

        if (fileName) {
            // Delete a specific file
            await deleteObject(null, containerName, sanitizedPrefix);
            console.log(`[DataStore] Deleted file: ${sanitizedPrefix}`);
        } else {
            // Delete all files matching the prefix
            const objectKeys = await listObjects(null, containerName, sanitizedPrefix);

            for (const key of objectKeys) {
                await deleteObject(null, containerName, key);
            }
            
            console.log(`[DataStore] Deleted ${objectKeys.length} files from: ${sanitizedPrefix}`);
        }

    } catch (err) {
        console.error(`Error deleting data store files from ADLS: ${err.message}`);
        throw new Error(`Failed to delete data store files: ${err.message}`);
    }
}

/**
 * Lists all files in a data store.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} storeName - The name of the data store.
 * @returns {Promise<Array<string>>} - Array of file keys in the data store.
 */
async function listFiles(projectName, projectVersion, storeName) {
    try {        
        // Data store path: datastore/{projectName}/{projectVersion}/{storeName}/
        const adlsPrefix = `${datastorePrefix}/${projectName}/${projectVersion}/${storeName}`;

        // Validate and sanitize the ADLS prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(adlsPrefix, datastorePrefix);

        const objectKeys = await listObjects(null, containerName, sanitizedPrefix);
        
        console.log(`[DataStore] Found ${objectKeys.length} files in store: ${storeName}`);
        
        return objectKeys;

    } catch (err) {
        console.error(`Error listing data store files from ADLS: ${err.message}`);
        throw new Error(`Failed to list data store files: ${err.message}`);
    }
}

/**
 * Downloads a file from a data store in the ADLS container and saves it to a local path.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file to download.
 * @param {string} localPath - The local file system path where the file should be saved.
 */
async function downloadFile(projectName, projectVersion, storeName, fileName, localPath) {
    try {
        // Read file content from ADLS
        const fileContent = await readFile(projectName, projectVersion, storeName, fileName);
        
        // Write content to local file
        await fs.promises.writeFile(localPath, fileContent);
        
        console.log(`[DataStore] Downloaded file from ADLS to: ${localPath}`);
        
    } catch (err) {
        console.error(`Error downloading data store file from ADLS: ${err.message}`);
        throw new Error(`Failed to download data store file: ${err.message}`);
    }
}

module.exports = {
    createFile,
    readFile,
    deleteFiles,
    listFiles,
    downloadFile
};
