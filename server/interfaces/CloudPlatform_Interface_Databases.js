// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Cloud Platform Abstraction Layer for Database File Management
 * 
 * This module dynamically loads the appropriate database interface
 * based on the STORAGE_PROVIDER environment variable.
 * 
 * Supported platforms:
 * - AWS: Uses S3 for SQLite database file storage
 * - AZURE: Uses ADLS (Azure Data Lake Storage) for SQLite database file storage
 */

const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

let databaseInterface;

switch (storageProvider) {
    case 'AWS':
        databaseInterface = require('./AWS_S3_Interface_Databases.js');
        console.log('[CloudPlatform] Using AWS S3 Database Interface');
        break;
    
    case 'AZURE':
        databaseInterface = require('./Azure_ADLS_Interface_Databases.js');
        console.log('[CloudPlatform] Using Azure ADLS Database Interface');
        break;
    
    default:
        throw new Error(`Unsupported STORAGE_PROVIDER for Databases: ${storageProvider}. Supported values: AWS, AZURE`);
}

// Export all functions from the selected interface
module.exports = databaseInterface;
