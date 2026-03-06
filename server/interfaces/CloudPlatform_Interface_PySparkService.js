// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Cloud Platform Abstraction Layer for PySpark Service
 * 
 * This module dynamically loads the appropriate PySpark service interface
 * based on the STORAGE_PROVIDER environment variable.
 * 
 * Supported platforms:
 * - AWS: Uses S3 for PySpark job output storage
 * - AZURE: Uses ADLS (Azure Data Lake Storage) for PySpark job output storage
 */

const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();

let pySparkInterface;

switch (storageProvider) {
    case 'AWS':
        pySparkInterface = require('./AWS_S3_Interface_PySparkService.js');
        console.log('[CloudPlatform] Using AWS S3 PySpark Service Interface');
        break;
    
    case 'AZURE':
        pySparkInterface = require('./Azure_ADLS_Interface_PySparkService.js');
        console.log('[CloudPlatform] Using Azure ADLS PySpark Service Interface');
        break;
    
    default:
        throw new Error(`Unsupported STORAGE_PROVIDER for PySparkService: ${storageProvider}. Supported values: AWS, AZURE`);
}

// Export all functions from the selected interface
module.exports = pySparkInterface;
