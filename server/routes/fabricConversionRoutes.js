/**
 * API Routes for Fabric Notebook to Visual Flow Conversion
 */

const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const FabricNotebookConverter = require('../utilities/fabricNotebookConverter');

// Configure multer for file uploads
const upload = multer({
    dest: 'server/temp/uploads/',
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        // Accept .py files and .ipynb files
        if (file.originalname.match(/\.(py|ipynb)$/)) {
            cb(null, true);
        } else {
            cb(new Error('Only .py and .ipynb files are allowed'));
        }
    }
});

/**
 * POST /api/fabric-conversion/detect
 * Detect if uploaded file is a Fabric notebook
 */
router.post('/detect', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const converter = new FabricNotebookConverter();
        const detection = await converter.detectFabricNotebook(req.file.path);

        // Clean up uploaded file
        await fs.unlink(req.file.path);

        res.json({
            success: true,
            fileName: req.file.originalname,
            detection
        });

    } catch (error) {
        console.error('Detection error:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

/**
 * POST /api/fabric-conversion/convert
 * Convert Fabric notebook to Visual Flow format
 */
router.post('/convert', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Get Bedrock interface from app context
        const bedrockInterface = req.app.get('bedrockInterface');
        
        if (!bedrockInterface) {
            return res.status(500).json({ 
                error: 'Bedrock interface not available. Please configure AWS credentials.' 
            });
        }

        const converter = new FabricNotebookConverter(bedrockInterface);

        // First detect if it's a Fabric notebook
        const detection = await converter.detectFabricNotebook(req.file.path);

        if (!detection.isFabricNotebook) {
            await fs.unlink(req.file.path);
            return res.status(400).json({
                success: false,
                error: 'File does not appear to be a Fabric notebook',
                detection
            });
        }

        // Read file content
        const content = await fs.readFile(req.file.path, 'utf-8');

        // Parse conversion options from request
        const options = {
            preserveComments: req.body.preserveComments !== 'false',
            targetStorage: req.body.targetStorage || 's3',
            includeSparkInit: req.body.includeSparkInit !== 'false'
        };

        // Convert
        const result = await converter.convertToVisualFlow(content, options);

        // Clean up uploaded file
        await fs.unlink(req.file.path);

        if (!result.success) {
            return res.status(500).json(result);
        }

        // Save converted file
        const outputFileName = `${path.basename(req.file.originalname, '.py')}_converted.py`;
        const outputPath = path.join('server/temp/downloads', outputFileName);

        // Ensure downloads directory exists
        await fs.mkdir('server/temp/downloads', { recursive: true });
        await fs.writeFile(outputPath, result.convertedCode, 'utf-8');

        res.json({
            success: true,
            fileName: req.file.originalname,
            outputFileName,
            detection,
            conversion: {
                originalSize: result.originalSize,
                convertedSize: result.convertedSize,
                timestamp: result.timestamp
            },
            downloadPath: `/api/fabric-conversion/download/${outputFileName}`
        });

    } catch (error) {
        console.error('Conversion error:', error);
        
        // Clean up uploaded file on error
        if (req.file) {
            try {
                await fs.unlink(req.file.path);
            } catch (unlinkError) {
                console.error('Error deleting temp file:', unlinkError);
            }
        }

        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

/**
 * POST /api/fabric-conversion/convert-text
 * Convert Fabric notebook code (as text) to Visual Flow format
 */
router.post('/convert-text', express.json({ limit: '10mb' }), async (req, res) => {
    try {
        const { code, options = {} } = req.body;

        if (!code) {
            return res.status(400).json({ error: 'No code provided' });
        }

        // Get Bedrock interface from app context
        const bedrockInterface = req.app.get('bedrockInterface');
        
        if (!bedrockInterface) {
            return res.status(500).json({ 
                error: 'Bedrock interface not available. Please configure AWS credentials.' 
            });
        }

        const converter = new FabricNotebookConverter(bedrockInterface);

        // Detect if it's Fabric notebook code
        const detection = await converter.detectFabricNotebook(code);

        if (!detection.isFabricNotebook && !req.body.forceConvert) {
            return res.status(400).json({
                success: false,
                error: 'Code does not appear to be a Fabric notebook. Set forceConvert=true to convert anyway.',
                detection
            });
        }

        // Convert
        const result = await converter.convertToVisualFlow(code, options);

        res.json({
            success: result.success,
            detection,
            convertedCode: result.convertedCode,
            error: result.error,
            conversion: {
                originalSize: result.originalSize,
                convertedSize: result.convertedSize,
                timestamp: result.timestamp
            }
        });

    } catch (error) {
        console.error('Text conversion error:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

/**
 * GET /api/fabric-conversion/download/:filename
 * Download converted file
 */
router.get('/download/:filename', async (req, res) => {
    try {
        const filePath = path.join('server/temp/downloads', req.params.filename);
        
        // Check if file exists
        await fs.access(filePath);
        
        res.download(filePath, req.params.filename, async (err) => {
            if (err) {
                console.error('Download error:', err);
                if (!res.headersSent) {
                    res.status(500).json({ error: 'Error downloading file' });
                }
            }
            
            // Clean up file after download
            try {
                await fs.unlink(filePath);
            } catch (unlinkError) {
                console.error('Error deleting downloaded file:', unlinkError);
            }
        });

    } catch (error) {
        console.error('File access error:', error);
        res.status(404).json({ error: 'File not found' });
    }
});

/**
 * GET /api/fabric-conversion/status
 * Get conversion service status
 */
router.get('/status', (req, res) => {
    const bedrockInterface = req.app.get('bedrockInterface');
    
    res.json({
        available: !!bedrockInterface,
        service: 'Fabric Notebook to Visual Flow Converter',
        version: '1.0.0',
        supportedFormats: ['.py', '.ipynb'],
        maxFileSize: '10MB'
    });
});

module.exports = router;
