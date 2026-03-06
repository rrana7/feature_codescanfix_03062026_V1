'use strict';

const express = require('express');
const router = express.Router();

// Import MongoDB interface for Roles
const mir = require('../interfaces/MongoDB_Interface_Roles.js');

// Route to List All Roles
router.get('/roles', async (req, res) => {
    try {
        const roles = await mir.getRoles();
        res.json(roles);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Create a New Role
router.post('/roles', async (req, res) => {
    const { roleName } = req.body;

    if (!roleName) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const role = await mir.createRole(req.body);
        res.status(200).json(role);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route to Update an Existing Role
router.patch('/roles/:id', async (req, res) => {
    const { id } = req.params;
    const updates = req.body;

    if (!updates || Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'Missing update fields' });
    }

    try {
        const role = await mir.updateRole(id, updates);

        if (!role) {
            return res.status(404).json({ error: 'Role not found' });
        }

        res.json(role);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route to Delete an Existing Role
router.delete('/roles/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const result = await mir.deleteRole(id);

        if (!result) {
            return res.status(404).json({ error: 'Role not found' });
        }

        res.send(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route to Role details by Id
router.get('/roles/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const roleData = await mir.getRoleDetails(id);
        res.json(roleData);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});
module.exports = router;
