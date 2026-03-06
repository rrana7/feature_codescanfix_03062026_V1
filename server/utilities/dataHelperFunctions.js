// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Config with input field properties
const inputFieldValidation = require('../data/inputFieldValidation.json');

/**
 * Extracts unique header names from an array of objects.
 *
 * @param {Array<Object>} data - An array of objects from which to extract header names.
 * @returns {Array<string>} - An array of unique header names as strings.
 */
function getHeaders(data) {
    // Check if the input data is an array and is non-empty
    if (!Array.isArray(data) || data.length === 0) {
        return [];
    }

    // Use a Set to collect unique keys from all objects in the array
    const headersSet = new Set();

    // Iterate over each object in the data array
    for (let i = 0; i < data.length; i++) {
        const item = data[i];
        // Iterate over each key in the current object and add it to the Set
        for (const key in item) {
            if (Object.prototype.hasOwnProperty.call(item, key)) {
                headersSet.add(key);
            }
        }
    }

    // Convert the Set back to an array and return it
    return Array.from(headersSet);
}

/**
 * Validates an input field value based on the specified field name and its corresponding validation rules.
 *
 * @param {String} fieldName - The name of the input field to validate.
 * @param {String} fieldValue - The value of the input field to validate.
 * @returns {Boolean} - True if the input value is valid, false otherwise.
 */
function validateInputField(fieldName, fieldValue) {
    const validationConfig = inputFieldValidation[fieldName];

    // Pass if no validations configured
    if (!validationConfig) {
        return true;
    }

    // Skip validation for objects and arrays (e.g., joinKey can be an array of {left, right} pairs)
    if (typeof fieldValue === 'object' && fieldValue !== null) {
        return true;
    }

    const { regex, maxLength, casing, minLength } = validationConfig;

    // Check if the field value is less than the minimum length
    if (minLength && fieldValue && fieldValue !== '' && fieldValue.length < parseInt(minLength)) {
        console.warn(`Validation failed: Field "${fieldName}" length ${fieldValue.length} is less than minimum length ${minLength}`);
        return false;
    }

    // Get regex pattern - handle platform-specific patterns
    let regexPattern = regex;
    if (regex && typeof regex === 'object') {
        const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();
        regexPattern = regex[storageProvider] || regex['AWS'];
    }

    // Create a regular expression from the pattern string
    let validRegex;
    if (regexPattern) {
        validRegex = new RegExp(`^[${regexPattern}]*$`);
    } else {
        validRegex = new RegExp('.*');
    }

    // Check if the field value matches the valid regex pattern
    if (!validRegex.test(fieldValue)) {
        console.warn(
            `Regex validation failed:\n` +
            `- Field Name: ${fieldName}\n` +
            `- Field Value: ${fieldValue}\n` +
            `- Regex Pattern: ^[${regexPattern}]*$`
        );
        return false;
    }

    // Check if the field value exceeds the maximum length
    if (maxLength && fieldValue.length > parseInt(maxLength)) {
        console.warn(`Validation failed: Field "${fieldName}" length ${fieldValue.length} exceeds maximum length ${maxLength}`);
        return false;
    }

    // Check if the casing matches the specified requirement
    if (casing === 'lower' && fieldValue !== fieldValue.toLowerCase()) {
        console.warn(`Validation failed: Field "${fieldName}" should be lowercase`);
        return false;
    }

    if (casing === 'upper' && fieldValue !== fieldValue.toUpperCase()) {
        console.warn(`Validation failed: Field "${fieldName}" should be uppercase`);
        return false;
    }

    // All validation checks passed
    return true;
}

/**
 * Validates and filters an input field value based on the specified field name and its corresponding validation rules.
 *
 * @param {String} fieldName - The name of the input field to validate.
 * @param {String} fieldValue - The value of the input field to validate.
 * @returns {String} - The filtered input value containing only valid characters and within the maximum length.
 */
function filterInputField(fieldName, fieldValue) {
    const validationConfig = inputFieldValidation[fieldName];

    if (!validationConfig) {
        console.warn(`No validation configuration found for field: ${fieldName}`);
        return fieldValue;
    }

    const { regex, maxLength, casing } = validationConfig;

    // Get regex pattern - handle platform-specific patterns
    let regexPattern = regex;
    if (regex && typeof regex === 'object') {
        const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();
        regexPattern = regex[storageProvider] || regex['AWS'];
    }

    // Create a regular expression from the pattern string
    const validRegex = new RegExp(`^[${regexPattern}]*$`);
    const invalidCharsRegex = new RegExp(`[^${regexPattern}]`, 'g');

    // Filter out invalid characters
    let filteredValue = fieldValue.replace(invalidCharsRegex, '');

    // Apply casing if specified
    if (casing === 'lower') {
        filteredValue = filteredValue.toLowerCase();
    } else if (casing === 'upper') {
        filteredValue = filteredValue.toUpperCase();
    }

    // Truncate the value if it exceeds the maximum length
    if (maxLength && filteredValue.length > parseInt(maxLength)) {
        filteredValue = filteredValue.slice(0, parseInt(maxLength));
    }

    // Check if the filtered value matches the valid regex pattern
    if (validRegex.test(filteredValue) || filteredValue === '') {
        return filteredValue;
    } else {
        return '';
    }
}

/**
 * Validates the properties of a single node with detailed error reporting.
 *
 * @param {Object} node - A node object expected to contain a data object with props.
 * @returns {Object} - Validation result with status and any error messages.
 */
function validateNodeProperties(node) {
    const result = {
        isValid: true,
        errors: []
    };

    // Check node structure
    if (!node) {
        result.isValid = false;
        result.errors.push('- Node is undefined or null');
        return result;
    }

    if (!node.data) {
        result.isValid = false;
        result.errors.push('- Node data is missing');
        return result;
    }

    if (!node.data.props) {
        result.isValid = false;
        result.errors.push('- Node props are missing');
        return result;
    }

    const props = node.data.props;
    
    // Validate each property
    for (let fieldName in props) {
        if (Object.prototype.hasOwnProperty.call(props, fieldName)) {
            const fieldValue = props[fieldName] ?? '';
            const isValid = validateInputField(fieldName, fieldValue);
            
            if (!isValid) {
                result.isValid = false;
                result.errors.push(`- Invalid value for field: ${fieldName}`);
            }
        }
    }
    
    return result;
}

/**
 * Validates that there are no duplicate aliases among a set of node properties.
 *
 * @param {Array} nodes - An array of nodes to be validated. Each node is an object expected to contain a data object with props.
 * @returns {Boolean} - Returns false if any duplicate aliases are found among the nodes; true otherwise.
 */
function validateDuplicateNodeProperties(nodes) {
    const aliasSet = new Set();

    // Traverse through all the nodes
    for (const node of nodes) {
        // Extract the alias from each node's data properties
        const alias = node.data.props.alias;

        // Check if the alias is already in the set
        if (aliasSet.has(alias)) {
            return false;
        }

        // Add the alias to the set for subsequent checks
        aliasSet.add(alias);
    }

    // If no duplicates were found, return false
    return true;
}

module.exports = {
    getHeaders,
    validateInputField,
    filterInputField,
    validateNodeProperties,
    validateDuplicateNodeProperties
};