// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

require('dotenv').config();

/**
 * Pattern-based mapping for model endpoint IDs to human-readable names
 * Matches models containing specific keywords (case-insensitive)
 * Patterns can have either a static displayName or a formatter function for dynamic names
 */
const MODEL_PATTERNS = [
    { 
        pattern: /sonnet[_-](\d+)[_-](\d+)/i, 
        formatter: (match) => `Sonnet ${match[1]}.${match[2]}`
    },
    { 
        pattern: /haiku[_-](\d+)[_-](\d+)/i, 
        formatter: (match) => `Haiku ${match[1]}.${match[2]}`
    },
    { pattern: /llama3?[_-]3.*70b/i, displayName: 'Llama 3.3 70B' },
    { pattern: /nova[_-]2[_-]lite/i, displayName: 'Nova 2 Lite' }
];

/**
 * Gets the display name for a given model endpoint ID using pattern matching
 * 
 * @param {string} endpointId - Model endpoint ID
 * @returns {string} - Human-readable display name or the endpoint ID if no pattern matches
 */
function getModelDisplayName(endpointId) {
    if (!endpointId) return endpointId;
    
    for (const { pattern, displayName, formatter } of MODEL_PATTERNS) {
        const match = pattern.exec(endpointId);
        if (match) {
            return formatter ? formatter(match) : displayName;
        }
    }
    
    return endpointId;
}

/**
 * Gets the endpoint ID for a given display name (searches available models)
 * Note: With pattern matching, this returns the first matching endpoint from environment
 * 
 * @param {string} displayName - Human-readable display name
 * @returns {string|null} - Model endpoint ID or null if not found
 */
function getModelEndpointId(displayName) {
    const modelEndpoints = process.env.AI_PERSONA_MODELS || process.env.AI_LLM_NAME || '';
    const endpointList = modelEndpoints.split(',').map(e => e.trim()).filter(Boolean);
    
    return endpointList.find(endpointId => getModelDisplayName(endpointId) === displayName) || null;
}

/**
 * Gets all available models from environment variable
 * 
 * @returns {Array<Object>} - Array of { id, name } objects
 */
function getAvailableModels() {
    const modelEndpoints = process.env.AI_PERSONA_MODELS || '';
    const defaultModel = process.env.AI_LLM_NAME || '';
    
    // Start with models from AI_PERSONA_MODELS if set, otherwise use AI_LLM_NAME
    let endpointList = modelEndpoints 
        ? modelEndpoints.split(',').map(e => e.trim()).filter(Boolean)
        : (defaultModel ? [defaultModel] : []);
    
    // Always ensure AI_LLM_NAME is included if it exists and not already in list
    if (defaultModel && !endpointList.includes(defaultModel)) {
        endpointList.unshift(defaultModel);
    }
    
    return endpointList.map(endpointId => ({
        id: endpointId,
        name: getModelDisplayName(endpointId)
    }));
}

/**
 * Validates if a given endpoint ID is in the list of available models
 * 
 * @param {string} endpointId - Model endpoint ID to validate
 * @returns {boolean} - True if valid, false otherwise
 */
function isValidModel(endpointId) {
    const modelEndpoints = process.env.AI_PERSONA_MODELS || '';
    const defaultModel = process.env.AI_LLM_NAME || '';
    
    // Start with models from AI_PERSONA_MODELS if set, otherwise use AI_LLM_NAME
    let endpointList = modelEndpoints 
        ? modelEndpoints.split(',').map(e => e.trim()).filter(Boolean)
        : (defaultModel ? [defaultModel] : []);
    
    // Always ensure AI_LLM_NAME is included if it exists and not already in list
    if (defaultModel && !endpointList.includes(defaultModel)) {
        endpointList.push(defaultModel);
    }
    
    return endpointList.includes(endpointId);
}

module.exports = {
    MODEL_PATTERNS,
    getModelDisplayName,
    getModelEndpointId,
    getAvailableModels,
    isValidModel
};
