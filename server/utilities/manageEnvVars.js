// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Replaces environment variable placeholders in a string with their values
 * Supports both regular env vars and stringified JSON objects with dot notation
 * 
 * @param {string} value - String that may contain ${var} or ${var.prop} placeholders
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @returns {string} String with environment variables replaced
 */
function lookupEnvVars(value, envVars) {    
    if (typeof value !== 'string') {
        return value;
    }

    let result = value;
    const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    Object.keys(envVars).forEach(envKey => {
        // Match ${var} or ${var.prop.subprop} for this specific envKey
        const placeholderRegex = new RegExp('\\${' + escapeRegExp(envKey) + '(\\.[^}]+)?}', 'g');

        result = result.replace(placeholderRegex, (match, path) => {
            if (!path) {
                return envVars[envKey];
            }

            // Remove leading dot and split remaining path
            const parts = path.slice(1).split('.');
            
            try {
                const objValue = JSON.parse(envVars[envKey]);
                // Navigate through the object using parts
                return parts.reduce((obj, part) => obj?.[part], objValue) ?? match;
            } catch (e) {
                return match; // Keep original if parsing fails
            }
        });
    });

    return result;
}

/**
 * Replaces values in a string with environment variable placeholders
 * 
 * @param {string} value - String that may contain values to be replaced with placeholders
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @param {string} [originalValue] - Optional original string containing env variable references
 * @returns {string} String with values replaced by environment variable placeholders
 */
function setEnvVars(value, envVars, originalValue) {
    if (typeof value !== 'string') {
        return value;
    }

    // Convert to array and sort by value length (longest first)
    const envEntries = Object.entries(envVars)
        .filter(([key, val]) => typeof val === 'string')
        .sort(([k1, a], [k2, b]) => b.length - a.length);

    let result = value;
    envEntries.forEach(([envKey, envValue]) => {
        const envPlaceholder = '${' + envKey + '}';
        
        // If originalValue is provided, only replace if the placeholder exists in originalValue
        if (originalValue !== undefined && originalValue !== null) {
            if (!originalValue.includes(envPlaceholder)) {
                return; // Skip this replacement if placeholder not in original
            }
        }

        if (envValue === value) {
            result = envPlaceholder;
        } else {
            // Escape the paceholder for regex
            const regex = new RegExp(envPlaceholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');

            // Normalize envValue with trailing /
            envValue = envValue.replace(/\/+$/, '') + '/';

            // Replace placeholder with normalized value
            result = result.replace(regex, envValue);
            
            // Remove unintended double slashes except after s3:// or s3a://
            result = result.replace(/(?<!s3:|s3a:)\/\/+/g, '/');

        }
    });

    return result;
}


/**
 * Replaces environment variable placeholders in nested object properties with their values
 * Supports both regular env vars and stringified JSON objects with dot notation
 * 
 * @param {Object} value - Object containing properties of a nodes
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @returns {Object} Node with environment variables replaced in its properties
 */
function lookupNestedEnvVars(value, envVars) {
    if (Array.isArray(value)) {
        return value.map(item => lookupNestedEnvVars(item, envVars));
    } else if (typeof value === 'object' && value !== null) {
        const newObj = {};
        for (const key in value) {
            if (Object.prototype.hasOwnProperty.call(value, key)) {
                newObj[key] = lookupNestedEnvVars(value[key], envVars);
            }
        }
        return newObj;
    } else if (typeof value === 'string') {
        return lookupEnvVars(value, envVars);
    }
    return value;
}


/**
 * Replaces environment variable placeholders in object properties with their values
 * Supports both regular env vars and stringified JSON objects with dot notation
 * 
 * @param {Object} node - Object containing properties that may have ${var} or ${var.prop} placeholders
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @returns {Object} Node with environment variables replaced in its properties
 */
function lookupEnvVarsForNode(node, envVars) {
    if (!node.props || typeof node.props !== 'object') {
        return node;
    }

    Object.keys(node.props).forEach(propKey => {
        let propValue = node.props[propKey];
            node.props[propKey] = lookupNestedEnvVars(propValue, envVars);
        });

    return node;
}

module.exports = {
    lookupEnvVars,
    setEnvVars,
    lookupEnvVarsForNode,
};