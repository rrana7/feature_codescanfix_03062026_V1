const fs = require('fs');
const { getObject, putObject, deleteObject, listObjects } = require('./AWS_S3_Interface_FileHandler.js');

// AWS credentials from environment variable
let awsCredentials = process.env.S3_FILESTORE_AWS_CREDENTIALS;
if (awsCredentials) {
    awsCredentials = JSON.parse(awsCredentials);
}

// Name of bucket to store file data
const bucketName = process.env.S3_FILESTORE_BUCKET_NAME;

// Prefix for data store storage
const datastorePrefix = process.env.S3_DATA_STORE_PREFIX || 'datastore';

/**
 * Validates and sanitizes a file path to ensure it is within the specified S3 bucket and prefix.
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
        throw new Error('Invalid file path. Path must be within the specified S3 bucket and prefix.');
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
 * Creates a file in a data store in the S3 bucket.
 *
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file.
 * @param {string} sourcePath - The source path of the file to upload.
 * @returns {Promise<string>} - The S3 URI (s3://bucket/path/to/file) where the file was uploaded.
 */
async function createFile(storeName, fileName, sourcePath) {
    try {
        // Data store path: datastore/{storeName}/{fileName}
        const s3FilePath = `${datastorePrefix}/${storeName}/${fileName}`;

        // Validate and sanitize the S3 file path
        const sanitizedFilePath = validateAndSanitizeFilePath(s3FilePath, datastorePrefix);

        // Read the file from the source path
        const fileContent = fs.readFileSync(sourcePath);

        // Determine the content type based on the file extension
        const contentType = getContentType(fileName);

        // Upload the file to S3
        await putObject(awsCredentials, bucketName, sanitizedFilePath, fileContent, contentType);

        // Return the full S3 URI
        return `s3://${bucketName}/${sanitizedFilePath}`;

    } catch (err) {
        console.error(`Error creating data store file in S3: ${err.message}`);
        throw new Error(`Failed to create data store file: ${err.message}`);
    }
}

/**
 * Reads a file from a data store in the S3 bucket.
 *
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file to read.
 * @returns {Promise<Buffer>} - The contents of the file as a buffer.
 */
async function readFile(storeName, fileName) {
    let s3FilePath = '';
    try {
        // Data store path: datastore/{storeName}/{fileName}
        s3FilePath = `${datastorePrefix}/${storeName}/${fileName}`;

        console.log(`[DataStore] Attempting to read file from S3 path: ${s3FilePath}`);

        // Validate and sanitize the S3 file path
        const sanitizedFilePath = validateAndSanitizeFilePath(s3FilePath, datastorePrefix);

        const fileContent = await getObject(awsCredentials, bucketName, sanitizedFilePath);
        return fileContent;

    } catch (err) {
        console.error(`Error reading data store file from S3: ${err.message}`);
        console.error(`Failed S3 path was: ${s3FilePath}`);
        throw new Error(`Failed to read data store file: ${err.message}`);
    }
}

/**
 * Deletes files or directories from a data store in the S3 bucket.
 *
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file to delete (optional).
 */
async function deleteFiles(storeName, fileName = '') {
    try {
        // Data store path: datastore/{storeName}/{fileName}
        let s3Prefix = `${datastorePrefix}/${storeName}`;
        
        if (fileName) {
            s3Prefix += `/${fileName}`;
        }

        // Validate and sanitize the S3 prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(s3Prefix, datastorePrefix);

        if (fileName) {
            // Delete a specific file
            await deleteObject(awsCredentials, bucketName, sanitizedPrefix);
            console.log(`[DataStore] Deleted file: ${sanitizedPrefix}`);
        } else {
            // Delete all files matching the prefix
            const objectKeys = await listObjects(awsCredentials, bucketName, sanitizedPrefix);

            for (const key of objectKeys) {
                await deleteObject(awsCredentials, bucketName, key);
            }
            
            console.log(`[DataStore] Deleted ${objectKeys.length} files from: ${sanitizedPrefix}`);
        }

    } catch (err) {
        console.error(`Error deleting data store files from S3: ${err.message}`);
        throw new Error(`Failed to delete data store files: ${err.message}`);
    }
}

/**
 * Lists all files in a data store.
 *
 * @param {string} storeName - The name of the data store.
 * @returns {Promise<Array<string>>} - Array of file keys in the data store.
 */
async function listFiles(storeName) {
    try {        
        // Data store path: datastore/{storeName}/
        const s3Prefix = `${datastorePrefix}/${storeName}`;

        // Validate and sanitize the S3 prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(s3Prefix, datastorePrefix);

        const objectKeys = await listObjects(awsCredentials, bucketName, sanitizedPrefix);
        
        console.log(`[DataStore] Found ${objectKeys.length} files in store: ${storeName}`);
        
        return objectKeys;

    } catch (err) {
        console.error(`Error listing data store files from S3: ${err.message}`);
        throw new Error(`Failed to list data store files: ${err.message}`);
    }
}

/**
 * Downloads a file from a data store in the S3 bucket and saves it to a local path.
 *
 * @param {string} storeName - The name of the data store.
 * @param {string} fileName - The name of the file to download.
 * @param {string} localPath - The local file system path where the file should be saved.
 */
async function downloadFile(storeName, fileName, localPath) {
    try {
        // Read file content from S3
        const fileContent = await readFile(storeName, fileName);
        
        // Write content to local file
        await fs.promises.writeFile(localPath, fileContent);
        
        console.log(`[DataStore] Downloaded file from S3 to: ${localPath}`);
        
    } catch (err) {
        console.error(`Error downloading data store file from S3: ${err.message}`);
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
