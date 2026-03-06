const fs = require('fs');
const path = require('path');
const { getObject, putObject, deleteObject, listObjects, listDirectories } = require('./Azure_ADLS_Interface_FileHandler.js');

// Name of container to store file data
const containerName = process.env.ADLS_FILESTORE_CONTAINER_NAME;

// Prefix containing file data
const prefix = process.env.ADLS_FILESTORE_PREFIX;

/**
 * Validates and sanitizes a file path to ensure it is within the specified ADLS container and prefix.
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
        throw new Error('Invalid file path. Path must be within the specified ADLS container and prefix.');
    }

    // Sanitize the file path to prevent path traversal attempts
    const sanitizedPath = filePath.replace(/\.\./g, '');

    console.log(`[FileStore] Path validation successful: ${sanitizedPath}`);
    return sanitizedPath;
}

/**
 * Creates a file in the ADLS container.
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
        const adlsFilePath = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/${fileName}`;

        // Validate and sanitize the ADLS file path
        const sanitizedFilePath = validateAndSanitizeFilePath(adlsFilePath);

        // Read the file from the source path
        const fileContent = fs.readFileSync(sourcePath);

        // Determine the content type based on the file extension
        const contentType = getContentType(fileName);

        // Upload the file to ADLS
        await putObject(null, containerName, sanitizedFilePath, fileContent, contentType);

    } catch (err) {
        console.error(`Error creating file in ADLS: ${err.message}`);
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
 * Reads a file from the ADLS container.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @param {string} fileName - The name of the file to read.
 * @param {string} partitionKey - The partition key (optional).
 * @param {string} partitionValue - The partition value (optional).
 * @returns {Promise<Buffer>} - The contents of the file as a buffer.
 */
async function readFile(projectName, projectVersion, dataFlowName, nodeId, fileName, partitionKey = '', partitionValue = '') {
    let adlsFilePath = '';
    try {
        if (partitionKey && partitionValue) {
            // Construct path with partition using separate parameters
            adlsFilePath = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/${partitionKey}=${partitionValue}/${fileName}`;
        } else {
            // Handle case where fileName may already contain partition structure
            adlsFilePath = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}/${fileName}`;
        }

        console.log(`[FileStore] Attempting to read file from ADLS path: ${adlsFilePath}`);

        // Validate and sanitize the ADLS file path
        const sanitizedFilePath = validateAndSanitizeFilePath(adlsFilePath);

        const fileContent = await getObject(null, containerName, sanitizedFilePath);
        return fileContent;

    } catch (err) {
        console.error(`Error reading file from ADLS: ${err.message}`);
        console.error(`Failed ADLS path was: ${adlsFilePath}`);
        throw new Error(`Failed to read file: ${err.message}`);
    }
}

/**
 * Deletes files or directories from the ADLS container based on the provided arguments.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow (optional).
 * @param {string} nodeId - The ID of the node (optional).
 * @param {string} fileName - The name of the file to delete (optional).
 */
async function deleteFiles(projectName, projectVersion, dataFlowName = '', nodeId = '', fileName = '') {
    try {
        let adlsPrefix = `${prefix}/${projectName}/${projectVersion}`;
        if (dataFlowName) {
            adlsPrefix += `/${dataFlowName}`;
            if (nodeId) {
                adlsPrefix += `/${nodeId}`;
                if (fileName) {
                    adlsPrefix += `/${fileName}`;
                }
            }
        }

        // Validate and sanitize the ADLS prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(adlsPrefix);

        if (fileName) {
            await deleteObject(null, containerName, adlsPrefix);
        } else {
            const objectKeys = await listObjects(null, containerName, sanitizedPrefix);

            for (const key of objectKeys) {
                await deleteObject(null, containerName, key);
            }
        }

    } catch (err) {
        console.error(`Error deleting files from ADLS: ${err.message}`);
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
            const adlsPrefix = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}`;

            // Validate and sanitize the ADLS prefix
            const sanitizedPrefix = validateAndSanitizeFilePath(adlsPrefix);

            const existingDirs = await listDirectories(null, containerName, sanitizedPrefix);

            for (const nodeId of existingDirs) {
                if (!nodes.has(nodeId)) {
                    // Delete node folder using deleteFiles
                    await deleteFiles(projectName, projectVersion, dataFlowName, nodeId);

                } else {
                    // Node exists in the flow, check for specific files to delete
                    const node = dataFlowData.nodes.find(n => n.id === nodeId);
                    const nodePrefix = `${sanitizedPrefix}/${nodeId}/`;
                    const existingFiles = await listObjects(null, containerName, nodePrefix);

                    for (const file of existingFiles) {
                        const fileName = path.basename(file);
                        if (!node.data.props.fileName || node.data.props.fileName !== fileName) {
                            // Delete the file if it's not in the current flow data
                            await deleteObject(null, containerName, file);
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
 * Lists all files in a specified node directory.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @returns {Promise<Array<string>>} - Array of file paths.
 */
async function listFiles(projectName, projectVersion, dataFlowName, nodeId) {
    try {
        const adlsPrefix = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}`;

        // Validate and sanitize the ADLS prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(adlsPrefix);

        const objectKeys = await listObjects(null, containerName, sanitizedPrefix);
        return objectKeys;

    } catch (err) {
        console.error(`Error listing files from ADLS: ${err.message}`);
        throw new Error(`Failed to list files: ${err.message}`);
    }
}

/**
 * Lists all partition directories in a specified node directory.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @returns {Promise<Array<string>>} - Array of partition directory names.
 */
async function listPartitions(projectName, projectVersion, dataFlowName, nodeId) {
    try {
        const adlsPrefix = `${prefix}/${projectName}/${projectVersion}/${dataFlowName}/${nodeId}`;

        // Validate and sanitize the ADLS prefix
        const sanitizedPrefix = validateAndSanitizeFilePath(adlsPrefix);

        const directories = await listDirectories(null, containerName, sanitizedPrefix);
        return directories;

    } catch (err) {
        console.error(`Error listing partitions from ADLS: ${err.message}`);
        throw new Error(`Failed to list partitions: ${err.message}`);
    }
}

/**
 * Creates a file in ADLS from a buffer with custom container and path.
 *
 * @param {string} targetContainerName - The target ADLS container name.
 * @param {string} adlsPath - The ADLS path (full path) for the file.
 * @param {Buffer} fileBuffer - The file content as a buffer.
 */
async function createFileFromBuffer(targetContainerName, adlsPath, fileBuffer) {
    try {
        // Extract filename from adlsPath to determine content type
        const fileName = adlsPath.split('/').pop();
        const contentType = getContentType(fileName);

        // Upload the buffer to ADLS
        await putObject(null, targetContainerName, adlsPath, fileBuffer, contentType);

    } catch (err) {
        console.error(`Error creating file from buffer in ADLS: ${err.message}`);
        throw new Error(`Failed to create file from buffer: ${err.message}`);
    }
}

/**
 * Reads a file directly from ADLS by container name and path.
 * Used for reading cached PDFs without requiring project structure parameters.
 *
 * @param {string} containerName - The name of the ADLS container.
 * @param {string} adlsPath - The ADLS path (full path) of the file.
 * @returns {Promise<Buffer>} - The contents of the file as a buffer.
 */
async function readFileDirectly(containerName, adlsPath) {
    try {
        console.log(`[FileStore] Reading file directly from ADLS: ${containerName}/${adlsPath}`);
        const fileContent = await getObject(null, containerName, adlsPath);
        return fileContent;
    } catch (err) {
        console.error(`Error reading file directly from ADLS: ${err.message}`);
        console.error(`Container: ${containerName}, Path: ${adlsPath}`);
        throw new Error(`Failed to read file directly: ${err.message}`);
    }
}

module.exports = {
    createFile,
    createFileFromBuffer,
    readFile,
    readFileDirectly,
    deleteFiles,
    vacuumFileStore,
    listFiles,
    listPartitions
};
