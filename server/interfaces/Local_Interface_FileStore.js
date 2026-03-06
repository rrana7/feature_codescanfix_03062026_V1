const fs = require('fs');
const path = require('path');

// Global variable store path
const storePath = path.join(__dirname, '../userFiles');

/**
 * Validates and sanitizes a file path to prevent path traversal attacks.
 *
 * @param {string} filePath - The file path to validate and sanitize.
 * @returns {string} - The sanitized file path.
 * @throws Will throw an error if the file path is invalid or attempts path traversal.
 */
function validateAndSanitizeFilePath(filePath) {
    // Resolve the file path to an absolute path
    const resolvedPath = path.resolve(filePath);

    // Ensure the resolved path starts with the allowed directory
    if (!resolvedPath.startsWith(storePath)) {
        throw new Error('Invalid file path. Path traversal is not allowed.');
    }

    // Sanitize the file path to prevent path traversal attempts
    const sanitizedPath = path.normalize(resolvedPath).replace(/^(\.\.(\/|\\|$))+/, '');

    return sanitizedPath;
}

/**
 * Moves a file from sourcePath to the constructed destination path after deleting existing files in the directory.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @param {string} fileName - The name of the file.
 * @param {string} sourcePath - The source path of the file to move.
 */
function createFile(projectName, projectVersion, dataFlowName, nodeId, fileName, sourcePath) {
    try {
        // Construct destination path
        const destDir = path.join(storePath, projectName, projectVersion, dataFlowName, nodeId);
        const destPath = path.join(destDir, fileName);

        // Validate and sanitize the destination path
        const sanitizedDestPath = validateAndSanitizeFilePath(destPath);

        // Ensure the destination directory exists
        if (!fs.existsSync(path.dirname(sanitizedDestPath))) {
            fs.mkdirSync(path.dirname(sanitizedDestPath), { recursive: true });
        }

        // Move (rename) the file
        fs.renameSync(sourcePath, sanitizedDestPath);

    } catch (err) {
        console.error(`Error moving file from ${sourcePath} to ${path.join(storePath, projectName, projectVersion, dataFlowName, nodeId, fileName)}:`, err.message);
        throw new Error(`Failed to move file: ${err.message}`);
    }
}

/**
 * Reads a file from the constructed path and returns its contents as a buffer.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {string} nodeId - The ID of the node.
 * @param {string} fileName - The name of the file to read.
 * @returns {Buffer} - The contents of the file as a buffer.
 */
function readFile(projectName, projectVersion, dataFlowName, nodeId, fileName) {
    try {
        // Construct the file path
        const filePath = path.join(storePath, projectName, projectVersion, dataFlowName, nodeId, fileName);

        // Validate and sanitize the file path
        const sanitizedFilePath = validateAndSanitizeFilePath(filePath);

        // Read file and return as buffer
        const fileBuffer = fs.readFileSync(sanitizedFilePath);
        return fileBuffer;

    } catch (err) {
        console.error(`Error reading file from ${path.join(storePath, projectName, projectVersion, dataFlowName, nodeId, fileName)}:`, err.message);
        throw new Error(`Failed to read file: ${err.message}`);
    }
}

/**
 * Deletes files or directories based on the provided arguments.
 * 
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow (optional).
 * @param {string} nodeId - The ID of the node (optional).
 * @param {string} fileName - The name of the file to delete (optional).
 */
function deleteFiles(projectName, projectVersion, dataFlowName = '', nodeId = '', fileName = '') {
    let targetPath;
    try {
        // Construct the path based on the provided arguments
        targetPath = path.join(storePath, projectName, projectVersion);
        if (dataFlowName) {
            targetPath = path.join(targetPath, dataFlowName);
            if (nodeId) {
                targetPath = path.join(targetPath, nodeId);
                if (fileName) {
                    targetPath = path.join(targetPath, fileName);
                }
            }
        }

        // Validate and sanitize the target path
        const sanitizedTargetPath = validateAndSanitizeFilePath(targetPath);

        // Check if the path exists
        if (fs.existsSync(sanitizedTargetPath)) {
            // Delete the specific file or the entire directory
            if (fileName) {
                fs.unlinkSync(sanitizedTargetPath);
            } else {
                fs.rmSync(sanitizedTargetPath, { recursive: true });
            }

            // Recursively delete parent directories if they are empty
            removeEmptyParentDirectories(path.dirname(sanitizedTargetPath));
        }

    } catch (err) {
        console.error(`Error deleting path ${targetPath}:`, err.message);
        throw new Error(`Failed to delete files: ${err.message}`);
    }
}

/**
 * Recursively removes parent directories if they are empty.
 * 
 * @param {string} dirPath - The directory path to start checking from.
 */
function removeEmptyParentDirectories(dirPath) {
    if (dirPath === storePath) return; // Stop at the storePath root

    try {
        const files = fs.readdirSync(dirPath);
        if (files.length === 0) {
            fs.rmdirSync(dirPath);
            removeEmptyParentDirectories(path.dirname(dirPath)); // Recursively check and delete
        }
    } catch (err) {
        console.error(`Error cleaning up directory ${dirPath}:`, err.message);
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
function vacuumFileStore(projectName, projectVersion, dataFlowName = '', dataFlowData = null) {
    try {
        if (!dataFlowData && !dataFlowName) {
            // No dataFlowName or dataFlowData provided, delete the entire project/version directory
            deleteFiles(projectName, projectVersion);
        } else if (!dataFlowData) {
            // No dataFlowData provided, delete the dataFlowName directory
            deleteFiles(projectName, projectVersion, dataFlowName);
        } else {
            // Perform impact analysis using dataFlowData
            const nodes = new Set(dataFlowData.nodes.map(node => node.id));
            const flowDir = path.join(storePath, projectName, projectVersion, dataFlowName);

            // Validate and sanitize the flow directory path
            const sanitizedFlowDir = validateAndSanitizeFilePath(flowDir);

            if (fs.existsSync(sanitizedFlowDir)) {
                const existingDirs = fs.readdirSync(sanitizedFlowDir);

                existingDirs.forEach(nodeId => {
                    if (!nodes.has(nodeId)) {
                        // Delete node folder using deleteFiles
                        deleteFiles(projectName, projectVersion, dataFlowName, nodeId);
                    } else {
                        // Node exists in the flow, check for specific files to delete
                        const node = dataFlowData.nodes.find(n => n.id === nodeId);

                        if (node.type === 'agent') return;

                        const nodeDir = path.join(sanitizedFlowDir, nodeId);
                        if (fs.existsSync(nodeDir)) {
                            const existingFiles = fs.readdirSync(nodeDir);
                            existingFiles.forEach(file => {
                                if (!node.data.props.fileName || node.data.props.fileName !== file) {
                                    // Delete the file if it's not in the current flow data
                                    deleteFiles(projectName, projectVersion, dataFlowName, nodeId, file);
                                }
                            });
                        }
                    }
                });
            }
        }
    } catch (err) {
        console.error(`Error performing vacuum on file store: ${err.message}`);
        throw new Error(`Vacuum failed: ${err.message}`);
    }
}

module.exports = {
    createFile,
    readFile,
    deleteFiles,
    vacuumFileStore
};
