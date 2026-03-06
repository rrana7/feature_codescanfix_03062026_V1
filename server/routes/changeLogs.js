'use strict';

const express = require('express');
const router = express.Router();

// Import MongoDB interface for Change Logs
const mic = require('../interfaces/MongoDB_Interface_ChangeLogs.js');

// Route to generate the change log
router.post('/changeLogs', async (req, res) => {
    try {
        const { jiraId, comments, projectName, projectVersion, dataFlowName, user } = req.body;
        
        const result = await mic.createChangeLogs(jiraId, comments, projectName, projectVersion, dataFlowName, user);
        res.status(200).json(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
})

module.exports = router;