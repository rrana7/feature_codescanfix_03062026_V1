// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * PostgreSQL connector for AI Vector DB
 * Supports: AWS (key-based), Azure (managed identity), Local (key-based)
 */

require('dotenv').config();
const { ManagedIdentityCredential, DefaultAzureCredential } = require('@azure/identity');

/**
 * Get access token for Azure PostgreSQL using Managed Identity (production) or Service Principal (local)
 * @returns {Promise<string>} - Access token
 */
async function getPostgreSQLAccessToken() {
    const userAssignedClientId = process.env.AZURE_USER_ASSIGNED_MI_CLIENT_ID;
    
    let credential;
    if (userAssignedClientId) {
        // Production: Use User-Assigned Managed Identity ONLY (no fallback)
        console.log(`[PostgreSQL] Using User-Assigned Managed Identity`);
        credential = new ManagedIdentityCredential(userAssignedClientId);
    } else {
        // Local development: Use DefaultAzureCredential (tries service principal, CLI, etc.)
        console.log(`[PostgreSQL] Using DefaultAzureCredential for local development`);
        credential = new DefaultAzureCredential();
    }
    
    const tokenResponse = await credential.getToken('https://ossrdbms-aad.database.windows.net/.default');
    return tokenResponse.token;
}

/**
 * Get PostgreSQL connection configuration
 * Returns connection config based on provider (AZURE uses MI, AWS/LOCAL use keys)
 * @returns {Promise<Object>} - { host, port, database, user, secret, ssl }
 */
async function getPostgreSQLConfig() {
    const provider = (process.env.RELATIONAL_DB_PROVIDER || 'LOCAL').toUpperCase();
    const dbSecret = JSON.parse(process.env.AI_VECT_DB_SECRET || '{}');
    const sslConfig = process.env.AI_VECT_DB_SSL === 'true' 
        ? { rejectUnauthorized: false } 
        : false;
    
    const baseConfig = {
        host: process.env.AI_VECT_DB_HOST,
        port: parseInt(process.env.AI_VECT_DB_PORT || '5432'),
        database: process.env.AI_VECT_DB_NAME || 'postgres',
        ssl: sslConfig
    };

    if (provider === 'AZURE') {
        // Azure PostgreSQL with Managed Identity or Service Principal
        const accessToken = await getPostgreSQLAccessToken();
        
        return {
            ...baseConfig,
            user: dbSecret.username || 'postgres', // AAD username
            password: accessToken, // Use access token as auth credential
        };
    } else {
        // AWS or Local PostgreSQL with key-based auth
        console.log(`[PostgreSQL] Using key-based authentication for ${provider} PostgreSQL`);
        
        return {
            ...baseConfig,
            user: dbSecret.username,
            password: dbSecret.password,
        };
    }
}

/**
 * Get PostgreSQL Pool configuration
 * @param {Object} poolOptions - Optional pool configuration overrides
 * @returns {Promise<Object>} - Pool configuration object
 */
async function getPostgreSQLPoolConfig(poolOptions = {}) {
    const config = await getPostgreSQLConfig();
    
    return {
        ...config,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        ...poolOptions
    };
}

module.exports = {
    getPostgreSQLConfig,
    getPostgreSQLPoolConfig,
    getPostgreSQLAccessToken
};
