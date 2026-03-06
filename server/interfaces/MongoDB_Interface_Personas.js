// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const crypto = require('crypto');
const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Load environment variables
require('dotenv').config();

// Define schema for tool configuration within a persona
const toolConfigSchema = new mongoose.Schema({
    toolName: { type: String, required: true },
    config: { type: mongoose.Schema.Types.Mixed, default: {} } // optional per-tool overrides
}, { _id: false });

// Define schema for output field definitions (structured output schema)
const outputFieldSchema = new mongoose.Schema({
    fieldName: { type: String, required: true },
    fieldType: { type: String, required: true, enum: ['text', 'number', 'boolean', 'date'], default: 'text' },
    fieldDescription: { type: String, maxlength: 200, default: '' }
}, { _id: false });

// Define schema for persona documents
const personaSchema = new mongoose.Schema({
    personaId: { type: String, required: true, index: true },
    projectName: { type: String, required: true, index: true },
    projectVersion: { type: String, required: true },
    personaName: { type: String, required: true },
    description: { type: String, maxlength: 1000 },
    userPrompt: { type: String, required: true },
    llmModel: { type: String, default: process.env.AI_LLM_NAME },
    selectedTools: [toolConfigSchema],
    outputFields: { type: [outputFieldSchema], default: [] },
    outputMode: { type: String, required: true, enum: ['tabular', 'document'], default: 'tabular' },
    downloadFormat: { type: String, enum: ['csv', 'json', 'pdf', 'parquet', 'sql', 'xml', 'docx', 'xlsx', null], default: null },
    createdBy: { type: String, required: true },
    lastModifiedBy: { type: String }
}, { timestamps: true });

// Create compound index for efficient queries
personaSchema.index({ projectName: 1, projectVersion: 1, createdAt: -1 });

// Virtual for checking if output is tabular
personaSchema.virtual('isTabularOutput').get(function () {
    return this.outputMode === 'tabular';
});

// Ensure virtuals are included in JSON/Object output
personaSchema.set('toJSON', { virtuals: true });
personaSchema.set('toObject', { virtuals: true });

// Initialize database connection - reuses the same DB as reports or uses its own
const dbName = process.env.DB_PERSONA_DATA || 'klcPersonas';
DatabaseConnector.connectToDatabase(mongoose, dbName);

// Create model
const Persona = mongoose.model('Persona', personaSchema);

/**
 * Creates a new persona definition
 *
 * @param {Object} personaData - Persona data
 * @param {string} personaData.projectName - Project name
 * @param {string} personaData.projectVersion - Project version
 * @param {string} personaData.personaName - Persona display name
 * @param {string} personaData.description - Persona description
 * @param {string} personaData.userPrompt - The user prompt / agent instructions
 * @param {string} personaData.llmModel - LLM model endpoint ID (optional, defaults to AI_LLM_NAME)
 * @param {Array} personaData.selectedTools - Array of { toolName, config } objects
 * @param {string} personaData.outputMode - Output mode: tabular or document
 * @param {string|null} personaData.downloadFormat - Download format: csv, pdf, parquet, sql, xml, docx, xlsx, or null
 * @param {string} personaData.createdBy - Username of creator
 * @returns {Promise<Object>} - Created persona document
 */
async function createPersona(personaData) {
    try {
        const personaId = crypto.randomBytes(16).toString('hex');

        const personaDoc = {
            personaId,
            projectName: personaData.projectName,
            projectVersion: personaData.projectVersion,
            personaName: personaData.personaName,
            description: personaData.description || '',
            userPrompt: personaData.userPrompt,
            llmModel: personaData.llmModel || process.env.AI_LLM_NAME,
            selectedTools: personaData.selectedTools || [],
            outputFields: personaData.outputFields || [],
            outputMode: personaData.outputMode,
            downloadFormat: personaData.downloadFormat || null,
            createdBy: personaData.createdBy,
            lastModifiedBy: personaData.createdBy
        };

        const persona = new Persona(personaDoc);
        await persona.save();

        console.log(`[MongoDB Personas] Created persona: ${personaId} for project ${personaData.projectName}`);

        return {
            personaId: persona.personaId,
            projectName: persona.projectName,
            projectVersion: persona.projectVersion,
            personaName: persona.personaName,
            description: persona.description,
            userPrompt: persona.userPrompt,
            llmModel: persona.llmModel,
            selectedTools: persona.selectedTools,
            outputFields: persona.outputFields,
            outputMode: persona.outputMode,
            downloadFormat: persona.downloadFormat,
            isTabularOutput: persona.isTabularOutput,
            createdBy: persona.createdBy,
            createdAt: persona.createdAt,
            updatedAt: persona.updatedAt
        };
    } catch (error) {
        console.error('[MongoDB Personas] Error creating persona:', error);
        throw error;
    }
}

/**
 * Updates an existing persona definition
 *
 * @param {string} personaId - Persona ID
 * @param {Object} updateData - Fields to update
 * @returns {Promise<Object>} - Updated persona document
 */
async function updatePersona(personaId, updateData) {
    try {
        const updated = await Persona.findOneAndUpdate(
            { personaId },
            {
                $set: {
                    ...updateData,
                    updatedAt: new Date()
                }
            },
            { new: true }
        );

        if (!updated) {
            throw new Error(`Persona not found: ${personaId}`);
        }

        console.log(`[MongoDB Personas] Updated persona: ${personaId}`);
        return updated;
    } catch (error) {
        console.error('[MongoDB Personas] Error updating persona:', error);
        throw error;
    }
}

/**
 * Gets all persona definitions for a project
 *
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @returns {Promise<Array>} - Array of persona documents
 */
async function getPersonas(projectName, projectVersion) {
    try {
        const personas = await Persona.find(
            { projectName, projectVersion }
        ).sort({ createdAt: -1 });

        console.log(`[MongoDB Personas] Found ${personas.length} personas for ${projectName} v${projectVersion}`);
        return personas;
    } catch (error) {
        console.error('[MongoDB Personas] Error getting personas:', error);
        throw error;
    }
}

/**
 * Gets a single persona by ID
 *
 * @param {string} personaId - Persona ID
 * @returns {Promise<Object>} - Persona document
 */
async function getPersonaById(personaId) {
    try {
        const persona = await Persona.findOne({ personaId });

        if (!persona) {
            throw new Error(`Persona not found: ${personaId}`);
        }

        console.log(`[MongoDB Personas] Retrieved persona: ${personaId}`);
        return persona;
    } catch (error) {
        console.error('[MongoDB Personas] Error getting persona:', error);
        throw error;
    }
}

/**
 * Deletes a persona
 *
 * @param {string} personaId - Persona ID
 * @returns {Promise<Object>} - Deletion result
 */
async function deletePersona(personaId) {
    try {
        const result = await Persona.deleteOne({ personaId });

        if (result.deletedCount === 0) {
            throw new Error(`Persona not found: ${personaId}`);
        }

        console.log(`[MongoDB Personas] Deleted persona: ${personaId}`);
        return { success: true, personaId };
    } catch (error) {
        console.error('[MongoDB Personas] Error deleting persona:', error);
        throw error;
    }
}

/**
 * Checks if a persona with the same name already exists for a project
 *
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @param {string} personaName - Persona name to check
 * @returns {Promise<boolean>} - True if a persona with this name exists
 */
async function personaNameExists(projectName, projectVersion, personaName) {
    try {
        const existing = await Persona.findOne(
            { projectName, projectVersion, personaName }
        );
        return !!existing;
    } catch (error) {
        console.error('[MongoDB Personas] Error checking persona name:', error);
        throw error;
    }
}

module.exports = {
    createPersona,
    updatePersona,
    getPersonas,
    getPersonaById,
    deletePersona,
    personaNameExists
};
