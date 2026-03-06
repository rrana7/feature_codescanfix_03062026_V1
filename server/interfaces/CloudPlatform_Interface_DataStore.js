// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Cloud Platform Abstraction Layer for Data Store
 * 
 * This module dynamically loads the appropriate data store interface
 * based on the STORAGE_PROVIDER environment variable.
 * 
 * Supported platforms:
 * - AWS: Uses S3 for data storage
 * - AZURE: Uses ADLS (Azure Data Lake Storage) for data storage
 */

const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

let dataStoreInterface;

switch (storageProvider) {
    case 'AWS':
        dataStoreInterface = require('./AWS_S3_Interface_DataStore.js');
        console.log('[CloudPlatform] Using AWS S3 Data Store');
        break;
    
    case 'AZURE':
        dataStoreInterface = require('./Azure_ADLS_Interface_DataStore.js');
        console.log('[CloudPlatform] Using Azure ADLS Data Store');
        break;
    
    default:
        throw new Error(`Unsupported STORAGE_PROVIDER for DataStore: ${storageProvider}. Supported values: AWS, AZURE`);
}

// Export all functions from the selected interface
module.exports = dataStoreInterface;
