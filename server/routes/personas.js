/**
 * Personas API Routes
 * 
 * Endpoints for creating, managing, and retrieving agent persona definitions
 */

'use strict';

const express = require('express');
const router = express.Router();
const mongoPersonas = require('../interfaces/MongoDB_Interface_Personas');
const mongoUsers = require('../interfaces/MongoDB_Interface_Users');
const { getToolGroups, TOOL_REGISTRY } = require('../agent/utils/tool-registry');
const { isValidModel } = require('../utilities/modelMappings');

// Import middleware to validate role permissions
const { checkRoleAccess } = require('./../middlewares/roleMiddleware.js');

/**
 * GET /api/projects/:projectName/:projectVersion/personas/tools
 * Returns the tool groups with their metadata for the Persona UI
 */
router.get('/projects/:projectName/:projectVersion/personas/tools', async (req, res) => {
    try {
        const groups = getToolGroups();
        res.status(200).json(groups);
    } catch (error) {
        console.error('[Personas API] Error fetching tool groups:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/projects/:projectName/:projectVersion/personas
 * Create a new persona definition
 * 
 * Body:
 * - personaName: string (required)
 * - description: string (optional)
 * - userPrompt: string (required)
 * - selectedTools: Array<{ toolName: string, config: object }> (required)
 * - outputMode: string (required - tabular or document)
 * - downloadFormat: string (optional - csv, pdf, parquet, sql, xml, docx, xlsx)
 */
router.post('/projects/:projectName/:projectVersion/personas', async (req, res) => {
    try {
        const { projectName, projectVersion } = req.params;
        const { personaName, description, userPrompt, llmModel, selectedTools, outputMode, downloadFormat, outputFields } = req.body;
        const userId = req.headers['user-id'] || req.headers['x-user-id'];

        // Fetch username from MongoDB
        let username = 'system';
        if (userId) {
            const user = await mongoUsers.getUserById(userId);
            username = user?.username || userId;
        }

        console.log(`[Personas API] Creating persona: ${personaName} for ${projectName} v${projectVersion}`);

        // Validation
        if (!personaName || !userPrompt || !outputMode) {
            return res.status(400).json({
                error: 'Missing required fields: personaName, userPrompt, outputMode'
            });
        }

        // Validate outputFields if provided
        if (outputFields && Array.isArray(outputFields) && outputFields.length > 0) {
            if (outputFields.length > 50) {
                return res.status(400).json({ error: 'Maximum of 50 output fields allowed' });
            }
            const validFieldTypes = ['text', 'number', 'boolean', 'date'];
            const fieldNames = new Set();
            for (const field of outputFields) {
                if (!field.fieldName || typeof field.fieldName !== 'string' || !field.fieldName.trim()) {
                    return res.status(400).json({ error: 'Each output field must have a non-empty fieldName' });
                }
                if (fieldNames.has(field.fieldName.trim())) {
                    return res.status(400).json({ error: `Duplicate output field name: "${field.fieldName.trim()}"` });
                }
                fieldNames.add(field.fieldName.trim());
                if (field.fieldType && !validFieldTypes.includes(field.fieldType)) {
                    return res.status(400).json({ error: `Invalid field type "${field.fieldType}". Must be one of: ${validFieldTypes.join(', ')}` });
                }
            }
        }

        // Validate outputMode
        const validOutputModes = ['tabular', 'document'];
        if (!validOutputModes.includes(outputMode)) {
            return res.status(400).json({
                error: `Invalid Output: ${outputMode}. Must be one of: ${validOutputModes.join(', ')}`
            });
        }

        // Validate llmModel if provided
        if (llmModel && !isValidModel(llmModel)) {
            return res.status(400).json({
                error: `Invalid LLM: ${llmModel}. Model is not in the list of available models.`
            });
        }

        // Validate downloadFormat if provided
        if (downloadFormat) {
            const validFormats = outputMode === 'tabular'
                ? ['csv', 'parquet', 'sql', 'xlsx', 'json']
                : ['pdf', 'xml', 'docx'];
            if (!validFormats.includes(downloadFormat)) {
                return res.status(400).json({
                    error: `Invalid File Format '${downloadFormat}' for ${outputMode} mode. Must be one of: ${validFormats.join(', ')}`
                });
            }
        }

        // Validate that document mode has a downloadFormat
        if (outputMode === 'document' && !downloadFormat) {
            return res.status(400).json({
                error: 'Download format is required for document output mode'
            });
        }

        // Validate selectedTools
        if (!selectedTools || !Array.isArray(selectedTools) || selectedTools.length === 0) {
            return res.status(400).json({
                error: 'At least one tool must be selected'
            });
        }

        // Validate tool names against available tools
        const availableToolNames = Object.keys(TOOL_REGISTRY);
        const invalidTools = selectedTools.filter(t => !availableToolNames.includes(t.toolName));
        if (invalidTools.length > 0) {
            return res.status(400).json({
                error: `Unknown tools: ${invalidTools.map(t => t.toolName).join(', ')}`
            });
        }

        // Check for duplicate persona name
        const nameExists = await mongoPersonas.personaNameExists(projectName, projectVersion, personaName);
        if (nameExists) {
            return res.status(409).json({
                error: `A persona with the name "${personaName}" already exists for this project. Please use a different name.`
            });
        }

        // Create persona
        const persona = await mongoPersonas.createPersona({
            projectName,
            projectVersion,
            personaName,
            description: description || '',
            userPrompt,
            llmModel: llmModel || null,
            selectedTools,
            outputFields: Array.isArray(outputFields) ? outputFields : [],
            outputMode,
            downloadFormat: downloadFormat || null,
            createdBy: username
        });

        console.log(`[Personas API] Persona created with ID: ${persona.personaId}`);

        res.status(201).json({
            personaId: persona.personaId,
            message: 'Persona created successfully',
            persona
        });

    } catch (error) {
        console.error('[Personas API] Error creating persona:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * PUT /api/projects/:projectName/:projectVersion/personas/:personaId
 * Update an existing persona definition
 */
router.put('/projects/:projectName/:projectVersion/personas/:personaId', async (req, res) => {
    try {
        const { projectName, projectVersion, personaId } = req.params;
        const { personaName, description, userPrompt, llmModel, selectedTools, outputMode, downloadFormat, outputFields } = req.body;
        const userId = req.headers['user-id'] || req.headers['x-user-id'];

        // Fetch username
        let username = 'system';
        if (userId) {
            const user = await mongoUsers.getUserById(userId);
            username = user?.username || userId;
        }

        console.log(`[Personas API] Updating persona: ${personaId}`);

        // Validation
        if (!personaName || !userPrompt || !outputMode) {
            return res.status(400).json({
                error: 'Missing required fields: personaName, userPrompt, outputMode'
            });
        }

        // Validate outputFields if provided
        if (outputFields && Array.isArray(outputFields) && outputFields.length > 0) {
            if (outputFields.length > 50) {
                return res.status(400).json({ error: 'Maximum of 50 output fields allowed' });
            }
            const validFieldTypes = ['text', 'number', 'boolean', 'date'];
            const fieldNames = new Set();
            for (const field of outputFields) {
                if (!field.fieldName || typeof field.fieldName !== 'string' || !field.fieldName.trim()) {
                    return res.status(400).json({ error: 'Each output field must have a non-empty fieldName' });
                }
                if (fieldNames.has(field.fieldName.trim())) {
                    return res.status(400).json({ error: `Duplicate output field name: "${field.fieldName.trim()}"` });
                }
                fieldNames.add(field.fieldName.trim());
                if (field.fieldType && !validFieldTypes.includes(field.fieldType)) {
                    return res.status(400).json({ error: `Invalid field type "${field.fieldType}". Must be one of: ${validFieldTypes.join(', ')}` });
                }
            }
        }

        // Validate outputMode
        const validOutputModes = ['tabular', 'document'];
        if (!validOutputModes.includes(outputMode)) {
            return res.status(400).json({
                error: `Invalid Output Mode: ${outputMode}. Must be one of: ${validOutputModes.join(', ')}`
            });
        }

        // Validate llmModel if provided
        if (llmModel && !isValidModel(llmModel)) {
            return res.status(400).json({
                error: `Invalid LLM: ${llmModel}. Model is not in the list of available models.`
            });
        }

        // Validate downloadFormat if provided
        if (downloadFormat) {
            const validFormats = outputMode === 'tabular'
                ? ['csv', 'parquet', 'sql', 'xlsx', 'json']
                : ['pdf', 'xml', 'docx'];
            if (!validFormats.includes(downloadFormat)) {
                return res.status(400).json({
                    error: `Invalid File Format '${downloadFormat}' for ${outputMode} mode. Must be one of: ${validFormats.join(', ')}`
                });
            }
        }

        // Validate that document mode has a downloadFormat
        if (outputMode === 'document' && !downloadFormat) {
            return res.status(400).json({
                error: 'Download format is required for document output mode'
            });
        }

        // Validate selectedTools
        if (!selectedTools || !Array.isArray(selectedTools) || selectedTools.length === 0) {
            return res.status(400).json({
                error: 'At least one tool must be selected'
            });
        }

        // Check name conflict (but allow keeping the same name for this persona)
        const nameExists = await mongoPersonas.personaNameExists(projectName, projectVersion, personaName);
        if (nameExists) {
            const existing = await mongoPersonas.getPersonaById(personaId);
            if (existing && existing.personaName !== personaName) {
                return res.status(409).json({
                    error: `A persona with the name "${personaName}" already exists for this project.`
                });
            }
        }

        const updateData = {
            personaName,
            description: description || '',
            userPrompt,
            llmModel: llmModel || null,
            selectedTools,
            outputFields: Array.isArray(outputFields) ? outputFields : [],
            outputMode,
            downloadFormat: downloadFormat || null,
            lastModifiedBy: username
        };

        const updated = await mongoPersonas.updatePersona(personaId, updateData);

        res.status(200).json({
            message: 'Persona updated successfully',
            persona: updated
        });

    } catch (error) {
        console.error('[Personas API] Error updating persona:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/projects/:projectName/:projectVersion/personas
 * Get all persona definitions for a project
 */
router.get('/projects/:projectName/:projectVersion/personas', async (req, res) => {
    try {
        const { projectName, projectVersion } = req.params;
        const personas = await mongoPersonas.getPersonas(projectName, projectVersion);
        res.status(200).json(personas);
    } catch (error) {
        console.error('[Personas API] Error fetching personas:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/projects/:projectName/:projectVersion/personas/:personaId
 * Get a single persona by ID
 */
router.get('/projects/:projectName/:projectVersion/personas/:personaId', async (req, res) => {
    try {
        const { personaId } = req.params;
        const persona = await mongoPersonas.getPersonaById(personaId);
        res.status(200).json(persona);
    } catch (error) {
        console.error('[Personas API] Error fetching persona:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * DELETE /api/projects/:projectName/:projectVersion/personas/:personaId
 * Delete a persona
 */
router.delete('/projects/:projectName/:projectVersion/personas/:personaId', async (req, res) => {
    try {
        const { personaId } = req.params;
        const result = await mongoPersonas.deletePersona(personaId);
        res.status(200).json(result);
    } catch (error) {
        console.error('[Personas API] Error deleting persona:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/projects/:projectName/:projectVersion/personas/generate-prompt
 * Generate an optimized agent prompt using LLM based on context
 */
router.post('/projects/:projectName/:projectVersion/personas/generate-prompt', async (req, res) => {
    try {
        const { projectName, projectVersion } = req.params;
        const { generationMode, promptAction, existingPrompt, context } = req.body;
        
        console.log(`[Personas API] Generating prompt for ${projectName} v${projectVersion}, mode: ${generationMode}, action: ${promptAction}`);
        
        // Validation
        if (!generationMode || !promptAction || !context) {
            return res.status(400).json({
                error: 'Missing required fields: generationMode, promptAction, context'
            });
        }
        
        // Check if GenAI is enabled
        if (process.env.AI_FEATURES_ENABLED !== 'yes') {
            return res.status(403).json({
                error: 'GenAI capabilities are currently disabled'
            });
        }
        
        // Generate prompt using LLM
        const lcf = require('../utilities/langchainFunctions');
        const prompt = await lcf.genPersonaPrompt(generationMode, promptAction, existingPrompt, context);
        
        res.status(200).json({
            prompt,
            message: 'Prompt generated successfully'
        });
        
    } catch (error) {
        console.error('[Personas API] Error generating prompt:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
