/**
 * Dashboards API Routes
 * 
 * Endpoints for creating, managing, and viewing dashboards
 */

'use strict';

const express = require('express');
const router = express.Router();
const mongoDashboards = require('../interfaces/MongoDB_Interface_Dashboards');
const mongoUsers = require('../interfaces/MongoDB_Interface_Users');
const cdb = require('../interfaces/MongoDB_Interface_Credentials');
const gldb = require('../interfaces/AWS_Athena_Interface_GlueDBs');
const { getS3Credentials } = require('../utilities/awsCrossAccountRole');

// Import middleware to validate role permissions
const { checkRoleAccess } = require('./../middlewares/roleMiddleware.js');

/**
 * GET /api/dashboards
 * Get all dashboards
 */
router.get('/dashboards', async (req, res) => {
    try {
        console.log('[Dashboards API] Fetching all dashboards');
        const dashboards = await mongoDashboards.getAllDashboards();
        res.status(200).json(dashboards);
    } catch (error) {
        console.error('[Dashboards API] Error fetching dashboards:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * GET /api/dashboards/:dashboardId
 * Get a specific dashboard by ID
 */
router.get('/dashboards/:dashboardId', async (req, res) => {
    try {
        const { dashboardId } = req.params;
        console.log(`[Dashboards API] Fetching dashboard: ${dashboardId}`);
        
        const dashboard = await mongoDashboards.getDashboardById(dashboardId);
        res.status(200).json(dashboard);
    } catch (error) {
        console.error('[Dashboards API] Error fetching dashboard:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({ error: error.message });
    }
});

/**
 * POST /api/dashboards
 * Create a new dashboard
 * 
 * Body:
 * - dashboardName: string
 * - description: string (optional)
 * - dataSource: string (e.g., 'glue')
 * - config: object
 *   - databaseName: string
 *   - tableName: string (optional)
 *   - sqlQuery: string (optional)
 *   - credentials: string (optional)
 *   - workgroup: string (optional)
 *   - crossAccountRoleArn: string (optional)
 */
router.post('/dashboards', async (req, res) => {
    try {
        const { dashboardName, description, dataSource, config } = req.body;
        const userId = req.headers['user-id'] || req.headers['x-user-id'];
        
        // Fetch username from MongoDB
        let username = 'system';
        if (userId) {
            const user = await mongoUsers.getUserById(userId);
            username = user?.username || userId;
        }

        console.log(`[Dashboards API] Creating dashboard: ${dashboardName}`);

        // Validation
        if (!dashboardName || !dataSource || !config || !config.databaseName) {
            return res.status(400).json({ 
                error: 'Missing required fields: dashboardName, dataSource, config.databaseName' 
            });
        }

        // Create dashboard
        const dashboard = await mongoDashboards.createDashboard({
            dashboardName,
            description,
            dataSource,
            config,
            createdBy: username
        });

        res.status(201).json(dashboard);

    } catch (error) {
        console.error('[Dashboards API] Error creating dashboard:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * PUT /api/dashboards/:dashboardId
 * Update an existing dashboard
 * 
 * Body:
 * - dashboardName: string
 * - description: string
 * - config: object
 * - columnMappings: array (optional)
 * - tiles: array (optional)
 */
router.put('/dashboards/:dashboardId', async (req, res) => {
    try {
        const { dashboardId } = req.params;
        const { dashboardName, description, config, columnMappings, tiles } = req.body;
        const userId = req.headers['user-id'] || req.headers['x-user-id'];
        
        // Fetch username from MongoDB
        let username = 'system';
        if (userId) {
            const user = await mongoUsers.getUserById(userId);
            username = user?.username || userId;
        }

        console.log(`[Dashboards API] Updating dashboard: ${dashboardId}`);

        // Validation
        if (!dashboardName || !config || !config.databaseName) {
            return res.status(400).json({ 
                error: 'Missing required fields: dashboardName, config.databaseName' 
            });
        }

        // Update dashboard
        const dashboard = await mongoDashboards.updateDashboard(dashboardId, {
            dashboardName,
            description,
            config,
            columnMappings,
            tiles,
            lastModifiedBy: username
        });

        res.status(200).json(dashboard);

    } catch (error) {
        console.error('[Dashboards API] Error updating dashboard:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({ error: error.message });
    }
});

/**
 * DELETE /api/dashboards/:dashboardId
 * Delete a dashboard
 */
router.delete('/dashboards/:dashboardId', async (req, res) => {
    try {
        const { dashboardId } = req.params;
        console.log(`[Dashboards API] Deleting dashboard: ${dashboardId}`);
        
        const result = await mongoDashboards.deleteDashboard(dashboardId);
        res.status(200).json({ message: 'Dashboard deleted successfully', ...result });
    } catch (error) {
        console.error('[Dashboards API] Error deleting dashboard:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({ error: error.message });
    }
});

/**
 * POST /api/dashboards/:dashboardId/execute
 * Execute a dashboard query and return results
 */
router.post('/dashboards/:dashboardId/execute', async (req, res) => {
    try {
        const { dashboardId } = req.params;
        console.log(`[Dashboards API] Executing dashboard: ${dashboardId}`);
        
        // Get dashboard configuration
        const dashboard = await mongoDashboards.getDashboardById(dashboardId);
        
        if (dashboard.dataSource === 'glue') {
            // Get AWS credentials if specified
            let credentials = null;
            if (dashboard.config.credentials) {
                credentials = await cdb.readCredential('aws', dashboard.config.credentials);
                
                // Get cross-account role credentials if specified
                if (dashboard.config.crossAccountRoleArn) {
                    try {
                        const s3Credentials = await getS3Credentials(
                            credentials.data, 
                            dashboard.config.crossAccountRoleArn
                        );
                        credentials.data = s3Credentials;
                    } catch (error) {
                        console.error('[Dashboards API] Failed to assume cross-account role:', error);
                        throw new Error(`Failed to assume cross-account role: ${error.message}`);
                    }
                }
            }

            // Build query
            let query = dashboard.config.sqlQuery;
            if (!query && dashboard.config.tableName) {
                query = `SELECT * FROM ${dashboard.config.tableName} LIMIT 100`;
            } else if (!query) {
                throw new Error('Either sqlQuery or tableName must be provided');
            }

            // Execute query using Athena
            const results = await gldb.queryGlueTable(
                credentials?.data || null,
                dashboard.config.databaseName,
                query,
                dashboard.config.workgroup || null
            );

            res.status(200).json({
                dashboardId: dashboard.dashboardId,
                dashboardName: dashboard.dashboardName,
                data: results,
                rowCount: results.length
            });
        } else {
            throw new Error(`Unsupported data source: ${dashboard.dataSource}`);
        }

    } catch (error) {
        console.error('[Dashboards API] Error executing dashboard:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
