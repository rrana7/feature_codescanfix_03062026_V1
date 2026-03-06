// This file dynamically returns allowable file sources based on cloud platform
// Usage (CommonJS): const { getAllowableFileSources } = require('../../data/allowableFileSources.js');
// Usage (ES6): import { getAllowableFileSources } from '../../../server/data/allowableFileSources.js';

/**
 * Get allowable file sources based on cloud platform
 * @param {string} cloudPlatform - 'AWS', 'AZURE', or 'LOCAL'
 * @returns {Array} Array of file source options
 */
function getAllowableFileSources(cloudPlatform = 'AWS') {
    const platform = (cloudPlatform || 'AWS').toUpperCase();
    
    const sources = [
        {
            title: "Local Disk",
            value: "local"
        }
    ];
    
    if (platform === 'AWS') {
        sources.push({
            title: "AWS S3 Bucket",
            value: "s3"
        });
    } else if (platform === 'AZURE') {
        sources.push({
            title: "Azure ADLS Container", 
            value: "adls"
        });
    } else if (platform === 'LOCAL') {
        // Only local disk for LOCAL platform
        return sources;
    }
    
    return sources;
}

// CommonJS export (for Node.js server)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getAllowableFileSources };
    module.exports.default = getAllowableFileSources('AWS');
}

// ES6 export (for Vue components - handled by build tools)
if (typeof exports !== 'undefined') {
    exports.getAllowableFileSources = getAllowableFileSources;
}
