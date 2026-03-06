// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Cloud Platform Abstraction Layer for File Handler
 * 
 * This module dynamically loads the appropriate file handler interface
 * based on the STORAGE_PROVIDER environment variable.
 * 
 * Supported platforms:
 * - AWS: Uses S3 for file storage
 * - AZURE: Uses ADLS (Azure Data Lake Storage) for file storage
 * - LOCAL: Uses local file system (development/testing)
 */

const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

let fileHandlerInterface;

switch (storageProvider) {
    case 'AWS':
        fileHandlerInterface = require('./AWS_S3_Interface_FileHandler.js');
        console.log('[CloudPlatform] Using AWS S3 File Handler');
        break;
    
    case 'AZURE':
        fileHandlerInterface = require('./Azure_ADLS_Interface_FileHandler.js');
        console.log('[CloudPlatform] Using Azure ADLS File Handler');
        break;
    
    case 'LOCAL':
        fileHandlerInterface = require('./Local_Interface_FileHandler.js');
        console.log('[CloudPlatform] Using Local File Handler');
        break;
    
    default:
        throw new Error(`Unsupported STORAGE_PROVIDER: ${storageProvider}. Supported values: AWS, AZURE, LOCAL`);
}

// Export all functions from the selected interface
module.exports = fileHandlerInterface;
