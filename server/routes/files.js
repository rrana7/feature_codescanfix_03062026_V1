'use strict';

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');

// Import interface to handle files
const lifh = require('../interfaces/Local_Interface_FileHandler.js');
const { getObject } = require('../interfaces/CloudPlatform_Interface_FileHandler.js');
const mongoCredentials = require('../interfaces/MongoDB_Interface_Credentials.js');

// Define the relative path for downloadable files
const downloadsDirectory = path.join(__dirname, '../downloads');

// Ensure key directories exist
lifh.ensureDirectoryExistsSync(downloadsDirectory);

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
    if (!resolvedPath.startsWith(downloadsDirectory)) {
        throw new Error('Invalid file path. Path traversal is not allowed.');
    }

    // Sanitize the file path to prevent path traversal attempts
    const sanitizedPath = path.normalize(resolvedPath).replace(/^(\.\.(\/|\\|$))+/, '');

    return sanitizedPath;
}

// Route to trigger browser file download
router.get('/files/download', async (req, res) => {
    const { fileName } = req.query;

    if (!fileName) {
        return res.status(400).json({ error: 'Missing required parameter' });
    }

    try {
        const filePath = path.join(downloadsDirectory, fileName);

        // Confirm that resolved file path is still in the downloads directory
        const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
        const sanitizedFileName = path.basename(sanitizedFilePath);

        // Determine Content-Disposition based on file extension
        const fileExt = path.extname(sanitizedFileName).toLowerCase();
        const viewableExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.txt', '.html', '.htm'];
        const disposition = viewableExtensions.includes(fileExt) ? 'inline' : 'attachment';

        res.setHeader('Content-Disposition', `${disposition}; filename=${sanitizedFileName}`);
        res.setHeader('Cache-Control', 'no-cache');

        const fileDownload = fs.createReadStream(filePath);
        fileDownload.pipe(res);

    } catch (error) {
        console.error('Error downloading file:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to save file data and create a ZIP file
router.post('/files/zip', async (req, res) => {
    const { fileName, data, format } = req.body;

    if (!fileName || !data || !format) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        lifh.cleanUpDirectory(downloadsDirectory);

        const jsonData = typeof data === 'string' ? JSON.parse(data) : data;
        const { filePath } = await lifh.writeFileData(downloadsDirectory, `${ fileName }.${ format }`, jsonData, format);
        const zipFile = await lifh.zipFileData(`${ fileName }.zip`, filePath);

        res.json({ fileName: zipFile.fileName, fileType: zipFile.fileType });

    } catch (error) {
        console.error('Error saving file:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to download file from cloud storage (S3/ADLS) and proxy through server
router.post('/files/s3-download', async (req, res) => {
    const { s3Path, credentialsName } = req.body;

    if (!s3Path) {
        return res.status(400).json({ error: 'Missing required parameter: s3Path' });
    }

    try {
        // Determine storage provider
        const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();
        
        // Parse cloud storage path (format: s3://bucket-name/path/to/file.ext or abfss://container@account.dfs.core.windows.net/path/to/file.ext)
        let bucketName, fileKey, fileName;
        
        if (storageProvider === 'AZURE') {
            // Azure ADLS path format: abfss://container@account.dfs.core.windows.net/path/to/file.ext
            const adlsPathRegex = /^abfss:\/\/([^@]+)@([^\/]+)\/(.+)$/;
            const match = s3Path.match(adlsPathRegex);
            
            if (!match) {
                return res.status(400).json({ error: 'Invalid ADLS path format. Expected: abfss://container@account.dfs.core.windows.net/path/to/file' });
            }
            
            bucketName = match[1]; // container name
            fileKey = match[3];
            fileName = path.basename(fileKey);
        } else {
            // AWS S3 path format: s3://bucket-name/path/to/file.ext
            const s3PathRegex = /^s3:\/\/([^\/]+)\/(.+)$/;
            const match = s3Path.match(s3PathRegex);

            if (!match) {
                return res.status(400).json({ error: 'Invalid S3 path format. Expected: s3://bucket-name/path/to/file' });
            }

            bucketName = match[1];
            fileKey = match[2];
            fileName = path.basename(fileKey);
        }

        // Get credentials if provided
        let credentials = null;
        if (credentialsName) {
            try {
                const credType = storageProvider === 'AZURE' ? 'azure' : 'aws';
                const credResult = await mongoCredentials.readCredential(credType, credentialsName);
                if (credResult && credResult.data) {
                    if (storageProvider === 'AZURE') {
                        credentials = {
                            accountName: credResult.data.accountName,
                            accountKey: credResult.data.accountKey
                        };
                    } else {
                        credentials = {
                            accessKeyId: credResult.data.accessKeyId,
                            secretAccessKey: credResult.data.secretAccessKey
                        };
                    }
                }
            } catch (error) {
                console.warn(`Credentials not found: ${credentialsName}. Using default credentials.`);
            }
        }

        // Download file from cloud storage
        const fileContent = await getObject(credentials, bucketName, fileKey, false);

        // Clean up downloads directory
        lifh.cleanUpDirectory(downloadsDirectory);

        // Save file to downloads directory
        const localFilePath = path.join(downloadsDirectory, fileName);
        fs.writeFileSync(localFilePath, fileContent);

        // Return the download URL
        const downloadUrl = `/api/files/download?fileName=${encodeURIComponent(fileName)}`;
        
        res.json({ 
            success: true, 
            downloadUrl,
            fileName
        });

    } catch (error) {
        console.error('Error downloading file from cloud storage:', error);
        res.status(500).json({ 
            error: 'Failed to download file from cloud storage',
            message: error.message 
        });
    }
});

module.exports = router;