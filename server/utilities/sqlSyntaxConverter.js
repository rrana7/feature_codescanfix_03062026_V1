// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Converts SQL syntax from one dialect to another based on configuration mappings
 * @param {string} sqlQuery - The SQL query to convert
 * @param {string} conversionType - The type of conversion (e.g., 'sparkSQLToAlaSQL')
 * @returns {string} - The converted SQL query
 * @throws {Error} - If conversion type is not supported or config file is invalid
 */
function convertSQLSyntax(sqlQuery, conversionType) {
    try {
        const config = loadConversionConfig(conversionType);
        let convertedSQL = (sqlQuery || '').trim();;
        
        // Apply regex replacements
        for (const conversion of config) {
            const regex = new RegExp(conversion.source, conversion.flags || 'gi');
            convertedSQL = convertedSQL.replace(regex, conversion.target);
        }

        return convertedSQL;
    } catch (error) {
        throw new Error(`SQL conversion failed: ${error.message}`);
    }
}

/**
 * Loads the conversion configuration from JSON file
 * @param {string} conversionType - The type of conversion
 * @returns {Object} - The conversion configuration
 * @throws {Error} - If config file not found or invalid
 */
function loadConversionConfig(conversionType) {
    try {
        // This would actually load from a JSON file in practice
        const configs = {
            sparkSQLToAlaSQL: require('../data/sparkSQLToAlaSQL.json')
        };

        if (!configs[conversionType]) {
            throw new Error(`Unsupported conversion type: ${conversionType}`);
        }

        return configs[conversionType];
    } catch (error) {
        throw new Error(`Failed to load conversion config: ${error.message}`);
    }
}

module.exports = {
    convertSQLSyntax
};