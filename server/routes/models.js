// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const express = require('express');
const router = express.Router();
const { getAvailableModels } = require('../utilities/modelMappings');

/**
 * GET /api/models/available
 * Returns the list of available LLM models from environment configuration
 */
router.get('/models/available', (req, res) => {
    try {
        const models = getAvailableModels();
        const defaultModelId = process.env.AI_LLM_NAME || '';
        const { getModelDisplayName } = require('../utilities/modelMappings');
        const defaultModelName = getModelDisplayName(defaultModelId);
        
        res.status(200).json({
            models,
            default: {
                id: defaultModelId,
                name: defaultModelName
            }
        });
    } catch (error) {
        console.error('[Models API] Error fetching available models:', error);
        res.status(500).json({ error: 'Failed to fetch available models' });
    }
});

module.exports = router;
