'use strict';

const express = require('express');
const router = express.Router();

// Import MongoDB interface for Projects
const mip = require('../interfaces/MongoDB_Interface_Projects.js');

// Import middleware to validate role permissions
const { checkRoleAccess } = require("./../middlewares/roleMiddleware.js");

// Import knowledge base sync utilities
const knowledgeBaseSync = require('../agent/utils/knowledge-base-sync.js');


// Route to List Projects
router.get('/projects', async (req, res) => {
    try {
        const projects = await mip.listProjects();
        res.json(projects);

    } catch (error) {
        console.error('Error retrieving projects:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Get Single Project
router.get('/projects/:projectName/:projectVersion', async (req, res) => {
    const { projectName, projectVersion } = req.params;

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const project = await mip.readProject(projectName, projectVersion);
        res.json(project);

    } catch (error) {
        console.error('Error retrieving project:', error);
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: 'Project not found' });
        }
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Create Project
router.post('/projects', checkRoleAccess, async (req, res) => {
    const { projectType, projectName, projectDescription, projectVersion } = req.body;
    const userId = req.headers['user-id'] || req.headers['x-user-id'] || 'system';

    if (!projectName || !projectDescription || !projectVersion) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        const result = await mip.createProject(projectType, projectName, projectDescription, projectVersion, userId);
        res.status(201).json(result);

    } catch (error) {
        console.error('Error creating project:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Update Project
router.put('/projects/:projectName/:projectVersion', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion } = req.params;
    const { projectData } = req.body;
    const userId = req.headers['user-id'] || req.headers['x-user-id'] || 'system';

    if (!projectName || !projectVersion) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    if (!projectData) {
        return res.status(400).json({ error: 'Missing projectData in request body' });
    }

    try {
        const result = await mip.updateProject(projectName, projectVersion, projectData, userId);
        res.json(result);

    } catch (error) {
        console.error('Error updating project:', error);
        if (error.message.includes('not found')) {
            return res.status(404).json({ error: 'Project not found' });
        }
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Route to Delete Project
router.delete('/projects/:projectName/:projectVersion/:projectType', checkRoleAccess, async (req, res) => {
    const { projectName, projectVersion, projectType } = req.params;

    if (!projectName || !projectVersion || !projectType) {
        return res.status(400).json({ error: 'Missing required parameters' });
    }

    try {
        const result = await mip.deleteProject(projectName, projectVersion, projectType);

        if (!result) {
            return res.status(404).json({ error: 'Project not found' });
        }

        // Remove all knowledge base embeddings for this project (async, don't await)
        if (process.env.AI_FEATURES_ENABLED === 'yes') {
            knowledgeBaseSync.removeProjectKnowledgeBase(projectName, projectVersion)
                .catch(err => console.error('Knowledge base cleanup failed:', err.message));
        }

        res.sendStatus(204);
        
    } catch (error) {
        console.error('Error deleting project:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;