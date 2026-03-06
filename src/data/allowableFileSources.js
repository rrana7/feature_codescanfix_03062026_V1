// This file dynamically returns allowable file sources based on cloud platform
// Usage: import { getAllowableFileSources } from '@/data/allowableFileSources.js';
//        const sources = getAllowableFileSources(cloudPlatform);

/**
 * Get allowable file sources based on cloud platform
 * @param {string} cloudPlatform - 'AWS', 'AZURE', or 'LOCAL'
 * @returns {Array} Array of file source options
 */
export function getAllowableFileSources(cloudPlatform = 'AWS') {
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

// Export default for backward compatibility (returns AWS by default)
export default getAllowableFileSources('AWS');
