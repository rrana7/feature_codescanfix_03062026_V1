// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const moment = require('moment');
const crypto = require('crypto');
const { Mongoose } = require('mongoose');
const mongoose = new Mongoose();
const DatabaseConnector = require('../utilities/DatabaseConnector');

// Load environment variables
require('dotenv').config();

// Define schema for dashboard documents
const dashboardSchema = new mongoose.Schema({
    dashboardId: { type: String, required: true, unique: true, index: true },
    dashboardName: { type: String, required: true },
    description: { type: String },
    dataSource: { type: String, required: true, enum: ['glue'], default: 'glue' }, // Future: add more sources
    config: {
        databaseName: { type: String, required: true },
        tableName: { type: String },
        sqlQuery: { type: String },
        credentials: { type: String }, // Credential name from credentials collection
        workgroup: { type: String },
        crossAccountRoleArn: { type: String }
    },
    columnMappings: [{
        source: { type: String, required: true },
        target: { type: String, required: true }
    }],
    tiles: [{
        title: { type: String, required: true },
        metric: { type: String, required: true, enum: ['count', 'sum', 'average', 'distinct_count', 'min', 'max'] },
        sourceField: { type: String },
        filter: {
            field: { type: String },
            operator: { type: String },
            value: { type: String }
        },
        format: { type: String, default: 'number', enum: ['number', 'percentage', 'currency'] },
        icon: { type: String, default: 'mdi-chart-box' },
        color: { type: String, default: 'primary' }
    }],
    createdBy: { type: String, required: true },
    lastModifiedBy: { type: String }
}, { timestamps: true });

// Create index for efficient queries
dashboardSchema.index({ createdAt: -1 });

// Stores Mongoose model instance
let Dashboard;

// Initialize database connection
const dbName = process.env.DB_PROJECT_DATA || 'projectData';
DatabaseConnector.connectToDatabase(mongoose, dbName).then(() => {
    // Create model after connection
    Dashboard = mongoose.model('Dashboard', dashboardSchema);
});

/**
 * Creates a new dashboard document in the database
 *
 * @param {Object} dashboardData - Dashboard data object
 * @param {string} dashboardData.dashboardName - Dashboard name
 * @param {string} dashboardData.description - Dashboard description
 * @param {string} dashboardData.dataSource - Data source type (e.g., 'glue')
 * @param {Object} dashboardData.config - Dashboard configuration
 * @param {string} dashboardData.config.databaseName - Database name
 * @param {string} dashboardData.config.tableName - Table name (optional)
 * @param {string} dashboardData.config.sqlQuery - SQL query (optional)
 * @param {string} dashboardData.config.credentials - Credentials name (optional)
 * @param {string} dashboardData.config.workgroup - Workgroup name (optional)
 * @param {string} dashboardData.config.crossAccountRoleArn - Cross-account role ARN (optional)
 * @param {string} dashboardData.createdBy - Username of creator
 * @returns {Promise<Object>} - Created dashboard document
 */
async function createDashboard(dashboardData) {
    try {
        const dashboardId = crypto.randomBytes(16).toString('hex');
        
        const dashboard = new Dashboard({
            dashboardId,
            dashboardName: dashboardData.dashboardName,
            description: dashboardData.description || '',
            dataSource: dashboardData.dataSource,
            config: dashboardData.config,
            createdBy: dashboardData.createdBy,
            lastModifiedBy: dashboardData.createdBy
        });

        await dashboard.save();
        console.log(`[MongoDB Dashboards] Created dashboard: ${dashboardId} - ${dashboardData.dashboardName}`);
        
        return {
            dashboardId: dashboard.dashboardId,
            dashboardName: dashboard.dashboardName,
            description: dashboard.description,
            dataSource: dashboard.dataSource,
            config: dashboard.config,
            createdBy: dashboard.createdBy,
            createdAt: dashboard.createdAt,
            updatedAt: dashboard.updatedAt
        };
    } catch (error) {
        console.error('[MongoDB Dashboards] Error creating dashboard:', error);
        throw error;
    }
}

/**
 * Retrieves all dashboards
 *
 * @returns {Promise<Array>} - Array of dashboard documents
 */
async function getAllDashboards() {
    try {
        const dashboards = await Dashboard.find()
            .select('-__v')
            .sort({ createdAt: -1 })
            .lean();

        console.log(`[MongoDB Dashboards] Retrieved ${dashboards.length} dashboards`);
        return dashboards;
    } catch (error) {
        console.error('[MongoDB Dashboards] Error retrieving dashboards:', error);
        throw error;
    }
}

/**
 * Retrieves a dashboard by ID
 *
 * @param {string} dashboardId - Dashboard ID
 * @returns {Promise<Object>} - Dashboard document
 */
async function getDashboardById(dashboardId) {
    try {
        const dashboard = await Dashboard.findOne({ dashboardId })
            .select('-__v')
            .lean();

        if (!dashboard) {
            throw new Error(`Dashboard not found: ${dashboardId}`);
        }

        console.log(`[MongoDB Dashboards] Retrieved dashboard: ${dashboardId}`);
        return dashboard;
    } catch (error) {
        console.error('[MongoDB Dashboards] Error retrieving dashboard:', error);
        throw error;
    }
}

/**
 * Updates a dashboard
 *
 * @param {string} dashboardId - Dashboard ID
 * @param {Object} updateData - Update data
 * @param {string} updateData.dashboardName - Dashboard name
 * @param {string} updateData.description - Dashboard description
 * @param {Object} updateData.config - Dashboard configuration
 * @param {Array} updateData.columnMappings - Column header mappings
 * @param {Array} updateData.tiles - Dashboard tiles configuration
 * @param {string} updateData.lastModifiedBy - Username of modifier
 * @returns {Promise<Object>} - Updated dashboard document
 */
async function updateDashboard(dashboardId, updateData) {
    try {
        const update = {
            dashboardName: updateData.dashboardName,
            description: updateData.description,
            config: updateData.config,
            lastModifiedBy: updateData.lastModifiedBy
        };

        // Only include columnMappings if it's provided
        if (updateData.columnMappings !== undefined) {
            update.columnMappings = updateData.columnMappings;
        }

        // Only include tiles if it's provided
        if (updateData.tiles !== undefined) {
            update.tiles = updateData.tiles;
        }

        const dashboard = await Dashboard.findOneAndUpdate(
            { dashboardId },
            { $set: update },
            { new: true, runValidators: true }
        ).select('-__v').lean();

        if (!dashboard) {
            throw new Error(`Dashboard not found: ${dashboardId}`);
        }

        console.log(`[MongoDB Dashboards] Updated dashboard: ${dashboardId}`);
        return dashboard;
    } catch (error) {
        console.error('[MongoDB Dashboards] Error updating dashboard:', error);
        throw error;
    }
}

/**
 * Deletes a dashboard
 *
 * @param {string} dashboardId - Dashboard ID
 * @returns {Promise<Object>} - Deletion result
 */
async function deleteDashboard(dashboardId) {
    try {
        const result = await Dashboard.deleteOne({ dashboardId });

        if (result.deletedCount === 0) {
            throw new Error(`Dashboard not found: ${dashboardId}`);
        }

        console.log(`[MongoDB Dashboards] Deleted dashboard: ${dashboardId}`);
        return { success: true, deletedCount: result.deletedCount };
    } catch (error) {
        console.error('[MongoDB Dashboards] Error deleting dashboard:', error);
        throw error;
    }
}

module.exports = {
    createDashboard,
    getAllDashboards,
    getDashboardById,
    updateDashboard,
    deleteDashboard
};
