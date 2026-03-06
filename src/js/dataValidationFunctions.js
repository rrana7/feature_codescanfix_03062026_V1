// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

import inputFieldValidation from '@/data/inputFieldValidation.json';
import store from '@/store';

/**
 * Validates and filters an input field value based on the specified field name and its corresponding validation rules.
 * Supports platform-specific validation rules for cloud platform-dependent fields.
 *
 * @param {String} fieldName - The name of the input field to validate.
 * @param {String} fieldValue - The value of the input field to validate.
 * @returns {String} - The filtered input value containing only valid characters and within the maximum length.
 */
export function validateInputField(fieldName, fieldValue) {
    const validationConfig = inputFieldValidation[fieldName];

    if (!validationConfig) {
        console.warn(`No validation configuration found for field: ${fieldName}`);
        return fieldValue;
    }

    // Get cloud platform from store (defaults to 'AWS')
    const storageProvider = store.state.envParameters?.storageProvider || 'AWS';

    // Extract validation rules (handle platform-specific configs)
    let regex = validationConfig.regex;
    let maxLength = validationConfig.maxLength;
    let casing = validationConfig.casing;

    // Handle platform-specific regex and tooltip
    if (typeof regex === 'object' && regex !== null && !Array.isArray(regex)) {
        regex = regex[storageProvider] || regex['AWS']; // Fallback to AWS if platform not found
    }

    // Create a regular expression from the pattern string
    let filteredValue = fieldValue;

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

    // Create a regular expression from the pattern string
    let validRegex;
    if (regex) {
        validRegex = new RegExp(`^[${regex}]*$`);

        // Filter out invalid characters
        const invalidCharsRegex = new RegExp(`[^${regex}]`, 'g');
        filteredValue = filteredValue.replace(invalidCharsRegex, '');

    } else {
        validRegex = new RegExp('.*');
    }

    // Check if the filtered value matches the valid regex pattern
    if (validRegex.test(filteredValue) || filteredValue === '') {
        return filteredValue;
    } else {
        return '';
    }
}

/**
 * Checks if a given string is non-blank and contains only alphanumeric characters,
 * underscores (_), hyphens (-), spaces, and periods (.).
 *
 * @param {string} str - The input string to be validated.
 * @returns {boolean} - Returns true if the string is non-blank and valid,
 *                      otherwise returns false.
 */
export function isValidString(str) {
    // Check if the string is non-blank
    if (!str || str.trim().length === 0) {
        return false;
    }

    // Regular expression to check for alphanumeric characters, underscores,
    // hyphens, spaces, and periods.
    const regex = /^[a-zA-Z0-9 _.-]+$/;

    // Test the string against the regular expression
    return regex.test(str);
}

export function isValidPassword(str) {
    // Check if the auth credential fits the regex criteria
    if (!str || str.trim().length === 0) {
        return false;
    }
    if (str.length < 8 || str.length > 50) {
        return false;
    }
    // Regular expression to check for alphanumeric characters, underscores,
    // hyphens, spaces, and periods.
    const regex = /^(?=.*[_.@$%!*?&-])[a-zA-Z0-9 _.@$%!*?&-]+$/;

    // Test the auth credential against the regular expression
    return regex.test(str);
}

// /**
// //  * Checks if all strings in a given array are non-blank and contain only alphanumeric
// //  * characters, underscores (_), hyphens (-), spaces, and periods (.).
// //  *
// //  * @param {string[]} arr - The array of strings to be validated.
// //  * @returns {boolean} - Returns true if all strings in the array are valid,
// //  *                      otherwise returns false.
// //  */
// // export function isValidStrings(arr) {
// //     return arr.reduce((isAllValid, currentString) => {
// //         return isAllValid && isValidString(currentString);
// //     }, true);
// // }

/**
 * Filters an input value based on a range of allowed characters.
 * 
 * @param {String} value - The input value to be filtered.
 * @param {String} pattern - The pattern string for allowed characters (e.g., 'a-z0-9_').
 * @param {Boolean} toLowerCase (optional) - If true, convert input to lowercase; default is true.
 * @returns {String} - The filtered input value.
 */
export function filterInputValue(value, pattern, toLowerCase = true) {
    // Convert input to lowercase if specified
    let newValue = toLowerCase ? value.toLowerCase() : value;
  
    // Create a regular expression from the pattern string
    const regex = new RegExp(`^[${pattern}]*$`);
    const invalidCharsRegex = new RegExp(`[^${pattern}]`, 'g');
  
    // Filter out invalid characters
    if (regex.test(newValue) || newValue === '') {
        return newValue;
    } else {
        // Remove the invalid character and update the value
        return newValue.replace(invalidCharsRegex, '');
    }
}

/**
 * Checks if the file name ends with a certain file extension.
 *
 * @param {string} fileName - The name of the file to check.
 * @param {string} expectedExtension - The expected file extension (e.g., 'png', 'pdf', 'txt').
 * @returns {boolean} - Returns true if the file's extension matches the expected extension, false otherwise.
 */
export function isFileType(fileName, expectedExtension) {
    // Ensure the parameters are valid strings
    if (typeof fileName !== 'string' || typeof expectedExtension !== 'string') {
        throw new Error('Invalid input: fileName and expectedExtension should be of type string.');
    }

    // Ensure the expected extension does not include a dot (.)
    if (expectedExtension.startsWith('.')) {
        expectedExtension = expectedExtension.slice(1);
    }

    // Extract the file extension and compare it with the expected extension
    const fileExtension = fileName.split('.').pop().toLowerCase();
    return fileExtension === expectedExtension.toLowerCase();
}

/**
 * Merges two objects by updating the target object's values with the source object's values for matching keys.
 *
 * @param {Object} source - The source object from which values will be taken.
 * @param {Object} target - The target object which will be updated.
 * @returns {Object} - The updated target object.
 */
export function mergeObjects(source, target) {
    // First, copy all properties from source that aren't in target
    // This preserves dynamic properties like cachedPDF
    Object.keys(source).forEach(key => {
        if (!Object.prototype.hasOwnProperty.call(target, key)) {
            target[key] = source[key];
        }
    });
    
    // Then hydrate schema properties from source
    Object.keys(target).forEach(key => {
        if (Object.prototype.hasOwnProperty.call(source, key)) {
            target[key] = source[key];
        } else {
            target[key] = null;
        }
    });

    return target;
}

/**
 * Splits a given string by the specified delimiter and returns the last segment.
 * Handles cases where the input is null or undefined and strings without the delimiter.
 * 
 * @param {string|null|undefined} input - The input string to be split.
 * @param {string} delimiter - The delimiter by which to split the input string.
 * @returns {string|null} - The last segment of the string after splitting by the delimiter,
 * or the input itself if the delimiter is not found, or null if the input is null or undefined.
 * @throws {Error} - Throws an error if the input is not a string or if the delimiter is not a string.
 */
export function getLastSegment(input, delimiter) {
    // Check if the input is null or undefined
    if (!input) {
        return '';
    }

    // Ensure the input is a string
    if (typeof input !== 'string') {
        throw new Error('Input must be a string');
    }

    // Ensure the delimiter is a string
    if (typeof delimiter !== 'string') {
        throw new Error('Delimiter must be a string');
    }

    // Split the input by the delimiter
    const segments = input.split(delimiter);

    // Return the last segment, or the input itself if the delimiter was not found
    return segments[segments.length - 1];
}
/**
 * Validates an email address using a regular expression.
 *
 * @param {string} input The email address to validate.
 * @returns {boolean} True if the input is a valid email address format, otherwise false.
 */
export function isValidEmail(input) {
    // Check if input is a non-empty string.
    if (!input || input.trim().length === 0) {
        return false;
    }

    // Define the regular expression for validating email format.
    const regex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    // Test the input against the regex pattern.
    return regex.test(input);
}

/**
 * Gets platform-aware field tooltips based on the current cloud platform.
 * 
 * @param {Object} store - Vuex store instance
 * @returns {Object} - Object containing field tooltips adjusted for current platform
 */
export function getFieldTooltips(store) {
    const tooltips = {};
    const storageProvider = store.state.envParameters?.storageProvider || 'AWS';
    const fieldList = Object.keys(inputFieldValidation);
    
    for (const field of fieldList) {
        const fieldConfig = inputFieldValidation[field];
        let tooltip = fieldConfig.tooltip;
        
        // Handle platform-specific tooltips
        if (typeof tooltip === 'object' && tooltip !== null && !Array.isArray(tooltip)) {
            tooltip = tooltip[storageProvider] || tooltip['AWS']; // Fallback to AWS
        }
        
        tooltips[field] = tooltip;
    }
    
    return tooltips;
}
