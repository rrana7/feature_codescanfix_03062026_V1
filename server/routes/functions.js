'use strict';

const express = require('express');
const router = express.Router();
const path = require('path');

// Import cloud platform file handler (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const { listObjects, getObject, putObject, deleteObject } = require('../interfaces/CloudPlatform_Interface_FileHandler.js');

// Import middleware to validate role permissions
const { checkRoleAccess } = require('./../middlewares/roleMiddleware.js');

// S3 Configuration from environment variables
const BUCKET_NAME = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
const FUNCTIONS_PREFIX = process.env.EXEC_PYSPARK_S3_PREFIX_FUNCS;

// Helper function to map function type to file extension and MIME type
function getFileInfo(functionType) {
    const mappings = {
        'python': { extension: '.py', mimeType: 'text/x-python' },
        'javascript': { extension: '.js', mimeType: 'text/javascript' },
        'java': { extension: '.java', mimeType: 'text/x-java-source' },
        'sql': { extension: '.sql', mimeType: 'text/x-sql' }
    };

    return mappings[functionType.toLowerCase()] || { 
        extension: '.txt', 
        mimeType: 'text/plain' 
    };
}

// List custom functions (GET /functions/:functionType)
router.get('/functions/:functionType/:projectName', async (req, res) => {
    const { functionType, projectName } = req.params;
    const { extension } = getFileInfo(functionType);

    try {
        const files = await listObjects(null, BUCKET_NAME, `${FUNCTIONS_PREFIX}/${projectName}`);
        const functions = files
            .filter(file => file.endsWith(extension))
            .map(file => {
                const fileName = file.replace(`${FUNCTIONS_PREFIX}/${projectName}`, '');
                return {
                    name: path.parse(fileName).name,
                    type: functionType
                };
            });
        res.json(functions);
    } catch (error) {
        console.error('Error listing custom functions:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Get custom function code (GET /functions/:functionType/:functionName)
router.get('/functions/:functionType/:functionName/:projectName', async (req, res) => {
    const { functionType, functionName, projectName } = req.params;
    const { extension } = getFileInfo(functionType);

    if (!functionName) {
        return res.status(400).json({ error: 'Function name is required' });
    }

    try {
        const fullPath = path.posix.join(FUNCTIONS_PREFIX, `/${projectName}/${functionName}${extension}`);
        const code = await getObject(null, BUCKET_NAME, fullPath, true);
        res.json({
            name: functionName,
            type: functionType,
            code
        });
    } catch (error) {
        if (error.code === 'NoSuchKey') {
            return res.status(404).json({ error: 'Function not found' });
        }
        console.error('Error reading custom function:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Create/Update custom function (PUT /functions/:functionType/:functionName)
router.put('/functions/:functionType/:functionName/:projectName', async (req, res) => {
    const { functionType, functionName, projectName } = req.params;
    const { extension, mimeType } = getFileInfo(functionType);
    const { code } = req.body;

    if (!functionName || !code) {
        return res.status(400).json({ error: 'Function name and code are required' });
    }

    try {
        const fullPath = path.posix.join(FUNCTIONS_PREFIX, `/${projectName}/${functionName}${extension}`);
        await putObject(null, BUCKET_NAME, fullPath, code, mimeType);
        res.status(200).json({
            name: functionName,
            type: functionType,
            message: 'Function updated successfully'
        });
    } catch (error) {
        console.error('Error updating custom function:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Delete custom function (DELETE /functions/:functionType/:functionName)
router.delete('/functions/:functionType/:functionName/:projectName', async (req, res) => {
    const { functionType, functionName, projectName } = req.params;
    const { extension } = getFileInfo(functionType);

    if (!functionName) {
        return res.status(400).json({ error: 'Function name is required' });
    }

    try {
        const fullPath = path.posix.join(FUNCTIONS_PREFIX, `/${projectName}/${functionName}${extension}`);
        await deleteObject(null, BUCKET_NAME, fullPath);
        res.status(200).json({
            name: functionName,
            type: functionType,
            message: 'Function deleted successfully'
        });
    } catch (error) {
        if (error.code === 'NoSuchKey') {
            return res.status(404).json({ error: 'Function not found' });
        }
        console.error('Error deleting custom function:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;
