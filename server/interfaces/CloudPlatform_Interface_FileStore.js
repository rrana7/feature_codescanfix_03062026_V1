// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Cloud Platform Abstraction Layer for File Store
 * 
 * This module dynamically loads the appropriate file store interface
 * based on the STORAGE_PROVIDER environment variable.
 * 
 * Supported platforms:
 * - AWS: Uses S3 for file storage
 * - AZURE: Uses ADLS (Azure Data Lake Storage) for file storage
 * - LOCAL: Uses local file system (development/testing)
 */

const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

let fileStoreInterface;

switch (storageProvider) {
    case 'AWS':
        fileStoreInterface = require('./AWS_S3_Interface_FileStore.js');
        console.log('[CloudPlatform] Using AWS S3 File Store');
        break;
    
    case 'AZURE':
        fileStoreInterface = require('./Azure_ADLS_Interface_FileStore.js');
        console.log('[CloudPlatform] Using Azure ADLS File Store');
        break;
    
    case 'LOCAL':
        fileStoreInterface = require('./Local_Interface_FileStore.js');
        console.log('[CloudPlatform] Using Local File Store');
        break;
    
    default:
        throw new Error(`Unsupported STORAGE_PROVIDER: ${storageProvider}. Supported values: AWS, AZURE, LOCAL`);
}

// Export all functions from the selected interface
module.exports = fileStoreInterface;
