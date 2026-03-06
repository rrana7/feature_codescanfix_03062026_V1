// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Utility to sync project access from MongoDB to PostgreSQL
 * This enables Row-Level Security (RLS) on data store tables
 * 
 * STATUS: NOT CURRENTLY USED
 * The current implementation uses project-level RLS only.
 * User-level access control is not implemented.
 * This file is preserved for future use if user-level access is needed.
 */

const { Pool } = require('pg');
const miu = require('../interfaces/MongoDB_Interface_Users.js');
const mip = require('../interfaces/MongoDB_Interface_Projects.js');

require('dotenv').config();

// Parse database credentials
const dbSecret = JSON.parse(process.env.AI_VECT_DB_SECRET);

// Parse SSL configuration
const sslConfig = process.env.AI_VECT_DB_SSL === 'true' 
    ? { rejectUnauthorized: false } 
    : false;

// Create PostgreSQL connection pool
const vectorDBPool = new Pool({
    host: process.env.AI_VECT_DB_HOST,
    port: parseInt(process.env.AI_VECT_DB_PORT),
    database: process.env.AI_VECT_DB_NAME,
    user: dbSecret.username,
    password: dbSecret.password,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
    ssl: sslConfig
});

/**
 * Sync a single user's project access to PostgreSQL
 * @param {string} userId - MongoDB user ID
 * @param {string} grantedBy - User who granted access (optional)
 * @returns {Promise<{success: boolean, accessCount: number, error?: string}>}
 */
async function syncUserProjectAccess(userId, grantedBy = 'system') {
    const client = await vectorDBPool.connect();
    
    try {
        // Get user from MongoDB
        const user = await miu.getUserPermissions(userId);
        
        if (!user) {
            return { success: false, error: 'User not found', accessCount: 0 };
        }

        // Get user's role to determine access level
        const isAppManager = user.entitlements?.isApplicationManager || false;
        const accessLevel = isAppManager ? 'admin' : 'write';

        await client.query('BEGIN');

        // Delete existing access for this user
        await client.query(
            'DELETE FROM project_access WHERE user_id = $1',
            [userId]
        );

        let accessCount = 0;

        // If application manager, grant access to ALL projects
        if (isAppManager) {
            // Get all projects from MongoDB
            const allProjects = await mip.listProjects();
            
            for (const project of allProjects) {
                await client.query(
                    `INSERT INTO project_access (user_id, project_name, project_version, access_level, granted_by)
                     VALUES ($1, $2, $3, $4, $5)
                     ON CONFLICT (user_id, project_name, project_version) 
                     DO UPDATE SET access_level = $4, granted_at = CURRENT_TIMESTAMP`,
                    [userId, project.name, project.version, accessLevel, grantedBy]
                );
                accessCount++;
            }
        } else {
            // For non-admin users, grant access based on their projects array
            if (user.projects && Array.isArray(user.projects)) {
                for (const projectRef of user.projects) {
                    // projectRef should be like "ProjectName_v1.0"
                    const parts = projectRef.split('_v');
                    if (parts.length !== 2) continue;

                    const projectName = parts[0];
                    const projectVersion = parts[1];

                    await client.query(
                        `INSERT INTO project_access (user_id, project_name, project_version, access_level, granted_by)
                         VALUES ($1, $2, $3, $4, $5)
                         ON CONFLICT (user_id, project_name, project_version) 
                         DO UPDATE SET access_level = $4, granted_at = CURRENT_TIMESTAMP`,
                        [userId, projectName, projectVersion, accessLevel, grantedBy]
                    );
                    accessCount++;
                }
            }
        }

        await client.query('COMMIT');

        return { success: true, accessCount };

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error syncing user project access:', error);
        return { success: false, error: error.message, accessCount: 0 };
    } finally {
        client.release();
    }
}

/**
 * Sync all users' project access to PostgreSQL
 * @returns {Promise<{success: boolean, userCount: number, totalAccess: number, error?: string}>}
 */
async function syncAllProjectAccess() {
    try {
        // Get all users from MongoDB
        const users = await miu.getUsersList();
        
        let userCount = 0;
        let totalAccess = 0;

        for (const user of users) {
            console.log(`Syncing access for user: ${user.username} (${user._id})`);
            const result = await syncUserProjectAccess(user._id, 'system');
            if (result.success) {
                userCount++;
                totalAccess += result.accessCount;
            }
        }

        return { success: true, userCount, totalAccess };

    } catch (error) {
        console.error('Error syncing all project access:', error);
        return { success: false, error: error.message, userCount: 0, totalAccess: 0 };
    }
}

/**
 * Grant a user access to a specific project
 * @param {string} userId - MongoDB user ID
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @param {string} accessLevel - Access level (read, write, admin)
 * @param {string} grantedBy - User who granted access
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function grantProjectAccess(userId, projectName, projectVersion, accessLevel = 'write', grantedBy = 'system') {
    const client = await vectorDBPool.connect();
    
    try {
        await client.query(
            `INSERT INTO project_access (user_id, project_name, project_version, access_level, granted_by)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (user_id, project_name, project_version) 
             DO UPDATE SET access_level = $4, granted_at = CURRENT_TIMESTAMP, granted_by = $5`,
            [userId, projectName, projectVersion, accessLevel, grantedBy]
        );

        return { success: true };

    } catch (error) {
        console.error('Error granting project access:', error);
        return { success: false, error: error.message };
    } finally {
        client.release();
    }
}

/**
 * Revoke a user's access to a specific project
 * @param {string} userId - MongoDB user ID
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function revokeProjectAccess(userId, projectName, projectVersion) {
    const client = await vectorDBPool.connect();
    
    try {
        await client.query(
            'DELETE FROM project_access WHERE user_id = $1 AND project_name = $2 AND project_version = $3',
            [userId, projectName, projectVersion]
        );

        return { success: true };

    } catch (error) {
        console.error('Error revoking project access:', error);
        return { success: false, error: error.message };
    } finally {
        client.release();
    }
}

/**
 * Check if a user has access to a project
 * @param {string} userId - MongoDB user ID
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @returns {Promise<{hasAccess: boolean, accessLevel?: string}>}
 */
async function checkUserProjectAccess(userId, projectName, projectVersion) {
    const client = await vectorDBPool.connect();
    
    try {
        const result = await client.query(
            'SELECT access_level FROM project_access WHERE user_id = $1 AND project_name = $2 AND project_version = $3',
            [userId, projectName, projectVersion]
        );

        if (result.rows.length > 0) {
            return { hasAccess: true, accessLevel: result.rows[0].access_level };
        }

        return { hasAccess: false };

    } catch (error) {
        console.error('Error checking project access:', error);
        return { hasAccess: false };
    } finally {
        client.release();
    }
}

module.exports = {
    syncUserProjectAccess,
    syncAllProjectAccess,
    grantProjectAccess,
    revokeProjectAccess,
    checkUserProjectAccess,
    vectorDBPool
};
