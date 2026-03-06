'use strict';

const express = require('express');
const router = express.Router();

// Import MongoDB interface for Users
const miu = require('../interfaces/MongoDB_Interface_Users.js');

// Route to List All Users
router.get('/users', async (req, res) => {
    try {
        const users = await miu.getUsersList();
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Create User
router.post('/users', async (req, res) => {
    const { username, email, password } = req.body;

    if (!username || !email) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const user = await miu.createUser({ username, email, password });
        res.status(200).json(user);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route to Update User
router.patch('/users/:username', async (req, res) => {
    const { username } = req.params;
    const updates = req.body;

    if (!updates || Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'Missing update fields' });
    }

    try {
        const user = await miu.updateUser(username, updates);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json(user);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route to Delete User
router.delete('/users/:username', async (req, res) => {
    const { username } = req.params;

    try {
        const result = await miu.deleteUser(username);

        if (!result) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.send(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route for User Login
router.post('/login', async (req, res) => {
    try {
        const { userName, password } = req.body;
        const response = await miu.login({ userName, password });
        res.json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Route to Reset User Credentials
router.post('/resetPassword', async (req, res) => {
    try {
        const data = req.body;
        await miu.resetPassword(data);
        res.sendStatus(200);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
    
});

// Route to get all entitlements
router.get('/users/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const users = await miu.getUserPermissions(id);
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to get user's toolbar preferences
router.get('/users/:username/toolbar-preferences', async (req, res) => {
    try {
        const { username } = req.params;
        const preferences = await miu.getToolbarPreferences(username);
        res.json(preferences);
    } catch (error) {
        console.error('Error getting toolbar preferences:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to update user's toolbar preferences
router.put('/users/:username/toolbar-preferences', async (req, res) => {
    try {
        const { username } = req.params;
        const { visibleButtons, buttonOrder } = req.body;

        if (!Array.isArray(visibleButtons) || !Array.isArray(buttonOrder)) {
            return res.status(400).json({ error: 'Invalid toolbar preferences format' });
        }

        const updated = await miu.updateToolbarPreferences(username, { visibleButtons, buttonOrder });
        res.json(updated);
    } catch (error) {
        console.error('Error updating toolbar preferences:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;
