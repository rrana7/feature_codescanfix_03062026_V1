'use strict';

const express = require('express');
const router = express.Router();

// Import MongoDB interface for Credentials
const mic = require('../interfaces/MongoDB_Interface_Credentials.js');


// Route to List Credentials
router.get('/credentials', async (req, res) => {
    try {
        const credentials = await mic.listCredentials();
        res.json(credentials);

    } catch (error) {
        console.error('Error retrieving credentials:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Create Credential
router.post('/credentials', async (req, res) => {
    const { credentialsType, credentialsName, credentialsData } = req.body;

    if (!credentialsType || !credentialsName || !credentialsData) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mic.createCredential(credentialsType, credentialsName, credentialsData);
        res.status(201).json(result);

    } catch (error) {
        console.error('Error creating credentials:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Read Credential
router.get('/credentials/:credentialsType/:credentialsName', async (req, res) => {
    const { credentialsType, credentialsName } = req.params;

    if (!credentialsType || !credentialsName) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const result = await mic.readCredential(credentialsType, credentialsName);

        if (!result) {
            return res.status(404).json({ error: 'Credentials not found' });
        }

        res.json(result.data);

    } catch (error) {
        console.error('Error retrieving credentials:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Update Credential
router.put('/credentials/:credentialsType/:credentialsName', async (req, res) => {
    const { credentialsType, credentialsName } = req.params;
    const { credentialsData } = req.body;

    if (!credentialsType || !credentialsName || !credentialsData) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mic.updateCredential(credentialsType, credentialsName, credentialsData);

        if (!result) {
            return res.status(404).json({ error: 'Credentials not found' });
        }

        res.json(result);

    } catch (error) {
        console.error('Error updating credentials:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Delete Credential
router.delete('/credentials/:credentialsType/:credentialsName', async (req, res) => {
    const { credentialsType, credentialsName } = req.params;

    if (!credentialsType || !credentialsName) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const result = await mic.deleteCredential(credentialsType, credentialsName);

        if (!result) {
            return res.status(404).json({ error: 'Credentials not found' });
        }

        res.sendStatus(204);
        
    } catch (error) {
        console.error('Error deleting credentials:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;