const fs = require('fs');
const path = require('path');
const { getObject, putObject, deleteObject, listObjects, listDirectories } = require('./AWS_S3_Interface_FileHandler.js');

// AWS credentials from environment variable
let awsCredentials = process.env.S3_FILESTORE_AWS_CREDENTIALS;
if (awsCredentials) {
    awsCredentials = JSON.parse(awsCredentials);
}

// Name of bucket to store file data
const bucketName = process.env.S3_FILESTORE_BUCKET_NAME;

// Prefix containing file data
const prefix = process.env.S3_FILESTORE_PREFIX;

/**
 * Validates and sanitizes a file path to ensure it is within the specified S3 bucket and prefix.
 *
 * @param {string} filePath - The file path to validate and sanitize.
 * @returns {string} - The sanitized file path.
 * @throws Will throw an error if the file path is invalid or attempts to access outside the allowed paths.
 */
function validateAndSanitizeFilePath(filePath) {
    // Ensure the file path starts with the allowed prefix
    if (!filePath.startsWith(prefix)) {
        console.error(`[FileStore] Validation failed - Path does not start with prefix: ${prefix}`);
        console.error(`[FileStore] Attempted path: ${filePath}`);
        throw new Error('Invalid file path. Path must be within the specified S3 bucket and prefix.');
    }

    // Sanitize the file path to prevent path traversal attempts
    const sanitizedPath = filePath.replace(/\.\./g, '');

    console.log(`[FileStore] Path validation successful: ${sanitizedPath}`);
    return sanitizedPath;
}

/**
 * Creates a file in the S3 bucket.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @param {string} fileName - The name of the file.
 * @param {string} sourcePath - The source path of the file to upload.
 */
async function createFile(projectName, projectVersion, dataFlowName, nodeId, fileName, sourcePath) {
    try {
        const s3FilePath = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/${fileName}`;

        // Validate and sanitize the S3 file path
        const sanitizedFilePath = validateAndSanitizeFilePath(s3FilePath);

        // Read the file from the source path
        const fileContent = fs.readFileSync(sourcePath);

        // Determine the content type based on the file extension
        const contentType = getContentType(fileName);

        // Upload the file to S3
        await putObject(awsCredentials, bucketName, sanitizedFilePath, fileContent, contentType);

    } catch (err) {
        console.error(`Error creating file in S3: ${err.message}`);
        throw new Error(`Failed to create file: ${err.message}`);
    }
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
        default:
            return 'application/octet-stream';
    }
}

/**
 * Reads a file from the S3 bucket.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @param {string} fileName - The name of the file to read.
 * @returns {Promise<Buffer>} - The contents of the file as a buffer.
 */
async function readFile(projectName, projectVersion, dataFlowName, nodeId, fileName, partitionKey = '', partitionValue = '') {
    let s3FilePath = '';
    try {
        if (partitionKey && partitionValue) {
            // Construct path with partition using separate parameters
            s3FilePath = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/${partitionKey}=${partitionValue}/${fileName}`;
        } else {
            // Handle case where fileName may already contain partition structure
            s3FilePath = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/${fileName}`;
        }

        console.log(`[FileStore] Attempting to read file from S3 path: ${s3FilePath}`);

        // Validate and sanitize the S3 file path
        const sanitizedFilePath = validateAndSanitizeFilePath(s3FilePath);

        const fileContent = await getObject(awsCredentials, bucketName, sanitizedFilePath);
        return fileContent;

    } catch (err) {
        console.error(`Error reading file from S3: ${err.message}`);
        console.error(`Failed S3 path was: ${s3FilePath}`);
        throw new Error(`Failed to read file: ${err.message}`);
    }
}

/**
 * Deletes files or directories from the S3 bucket based on the provided arguments.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow (optional).
 * @param {string} nodeId - The ID of the node (optional).
 * @param {string} fileName - The name of the file to delete (optional).
 */
async function deleteFiles(projectName, projectVersion, dataFlowName = '', nodeId = '', fileName = '') {
    try {
        let s3Prefix = `${prefix}/${projectName}/${projectVersion}`;
        if (dataFlowName) {
            s3Prefix += `/${dataFlowName}`;
            if (nodeId) {
                s3Prefix += `/${nodeId}`;
                if (fileName) {
                    s3Prefix += `/${fileName}`;
                }
            }
        }

        // Validate and sanitize the S3 prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(s3Prefix);

        if (fileName) {
            await deleteObject(awsCredentials, bucketName, s3Prefix);
        } else {
            const objectKeys = await listObjects(awsCredentials, bucketName, sanitizedPrefix);

            for (const key of objectKeys) {
                await deleteObject(awsCredentials, bucketName, key);
            }
        }

    } catch (err) {
        console.error(`Error deleting files from S3: ${err.message}`);
        throw new Error(`Failed to delete files: ${err.message}`);
    }
}

/**
 * Performs impact analysis to identify and delete directories for nodes that no longer exist in the flow.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow (optional).
 * @param {Object} dataFlowData - The data structure containing the nodes (optional).
 */
async function vacuumFileStore(projectName, projectVersion, dataFlowName = '', dataFlowData = null) {
    try {
        if (!dataFlowData && !dataFlowName) {
            // No dataFlowName or dataFlowData provided, delete the entire project/version directory
            await deleteFiles(projectName, projectVersion);
        } else if (!dataFlowData) {
            // No dataFlowData provided, delete the dataFlowName directory
            await deleteFiles(projectName, projectVersion, dataFlowName);
        } else {
            // Perform impact analysis using dataFlowData
            const nodes = new Set(dataFlowData.nodes.map(node => node.id));
            const s3Prefix = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}`;

            // Validate and sanitize the S3 prefix
            const sanitizedPrefix = validateAndSanitizeFilePath(s3Prefix);

            const existingDirs = await listDirectories(awsCredentials, bucketName, sanitizedPrefix);

            for (const nodeId of existingDirs) {
                if (!nodes.has(nodeId)) {
                    // Delete node folder using deleteFiles
                    await deleteFiles(projectName, projectVersion, dataFlowName, nodeId);

                } else {
                    // Node exists in the flow, check for specific files to delete
                    const node = dataFlowData.nodes.find(n => n.id === nodeId);

                    if (node.type === 'agent') continue;

                    const nodePrefix = `${sanitizedPrefix}/${nodeId}/`;
                    const existingFiles = await listObjects(awsCredentials, bucketName, nodePrefix);

                    for (const file of existingFiles) {
                        const fileName = path.basename(file);
                        if (!node.data.props.fileName || node.data.props.fileName !== fileName) {
                            // Delete the file if it's not in the current flow data
                            await deleteObject(awsCredentials, bucketName, file);
                        }
                    }
                }
            }
        }

    } catch (err) {
        console.error(`Error performing vacuum on file store: ${err.message}`);
        throw new Error(`Vacuum failed: ${err.message}`);
    }
}

/**
 * Creates a file in S3 from a buffer with custom bucket and key.
 *
 * @param {string} targetBucketName - The target S3 bucket name.
 * @param {string} s3Key - The S3 key (full path) for the file.
 * @param {Buffer} fileBuffer - The file content as a buffer.
 */
async function createFileFromBuffer(targetBucketName, s3Key, fileBuffer) {
    try {
        // Extract filename from s3Key to determine content type
        const fileName = s3Key.split('/').pop();
        const contentType = getContentType(fileName);

        // Upload the buffer to S3
        await putObject(awsCredentials, targetBucketName, s3Key, fileBuffer, contentType);

    } catch (err) {
        console.error(`Error creating file from buffer in S3: ${err.message}`);
        throw new Error(`Failed to create file from buffer: ${err.message}`);
    }
}

/**
 * Reads a file directly from S3 by bucket name and key.
 * Used for reading cached PDFs without requiring project structure parameters.
 *
 * @param {string} bucketName - The name of the S3 bucket.
 * @param {string} s3Key - The S3 key (full path) of the file.
 * @returns {Promise<Buffer>} - The contents of the file as a buffer.
 */
async function readFileDirectly(bucketName, s3Key) {
    try {
        console.log(`[FileStore] Reading file directly from S3: ${bucketName}/${s3Key}`);
        const fileContent = await getObject(awsCredentials, bucketName, s3Key);
        return fileContent;
    } catch (err) {
        console.error(`Error reading file directly from S3: ${err.message}`);
        console.error(`Bucket: ${bucketName}, Key: ${s3Key}`);
        throw new Error(`Failed to read file directly: ${err.message}`);
    }
}

module.exports = {
    createFile,
    createFileFromBuffer,
    readFile,
    readFileDirectly,
    deleteFiles,
    vacuumFileStore
};