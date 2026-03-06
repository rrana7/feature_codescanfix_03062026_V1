// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Casts all values in a Parquet record according to schema definitions
 * 
 * @param {Object} record - Input record object containing field values
 * @param {Object} schema - Parquet schema object
 * @param {Array<Object>} schema.fieldList - Array of field definitions
 * @param {string} schema.fieldList[].name - Field name
 * @param {string} schema.fieldList[].originalType - Original/logical Parquet type
 * @param {string} schema.fieldList[].primitiveType - Physical Parquet storage type
 * @param {number} [schema.fieldList[].scale] - Scale for decimal values
 * @returns {Object} Record object with all values cast to appropriate JavaScript types
 */
function castParquetRecord(record, schema) {
    // Create a new object to store cast values
    const castRecord = {};

    // Loop through each field in schema.fieldList
    schema.fieldList.forEach(field => {
        const { name } = field;
        const value = record[name];

        try {
            // Use castParquetValue for each field
            castRecord[name] = castParquetValue(value, field);
        } catch (error) {
            console.error(`Error casting field ${name}:`, error);
            castRecord[name] = value; // Keep original value on error
        }
    });

    return castRecord;
}

/**
 * Converts Parquet data types to appropriate JavaScript types based on schema information.
 * Handles both originalType and primitiveType conversions with error handling.
 * 
 * @param {any} value - The value to convert from the Parquet file
 * @param {Object} schema - The schema object containing type information
 * @param {string} [schema.originalType] - The logical/semantic type (e.g., 'UTF8', 'DECIMAL')
 * @param {string} schema.primitiveType - The physical storage type (e.g., 'BINARY', 'INT64')
 * @param {number} [schema.scale] - Scale for decimal values
 * @returns {any} The converted value in appropriate JavaScript type
 */
function castParquetValue(value, schema) {
    // Helper functions for validation
    const isInvalidNumber = (val) => 
        typeof val === 'number' && (isNaN(val) || !isFinite(val));

    const isInvalidDate = (val) => 
        val instanceof Date && isNaN(val.getTime());

    const isInvalidValue = (val) => 
        val === null || 
        val === undefined || 
        val === 'NULL' ||
        isInvalidNumber(val) || 
        isInvalidDate(val);

    // Initial validation
    if (isInvalidValue(value)) {
        return null;
    }

    let result;

    // First check originalType for semantic meaning
    if (schema.originalType) {
        switch (schema.originalType) {
            case 'UTF8': {
                result = Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
                break;
            }
            case 'DECIMAL': {
                if (Buffer.isBuffer(value)) {
                    result = parseDecimalBuffer(value, schema.precision, schema.scale);

                } else if (typeof value === 'bigint') {
                    result = Number(value) / Math.pow(10, schema.scale);

                } else if (typeof value === 'number') {
                    result = value;
                    
                } else {
                    result = null;
                }
                break;
            }
            case 'DATE': {
                result = typeof value === 'number' ?
                    new Date(value * 24 * 60 * 60 * 1000) :
                    new Date(value);
                break;
            }
            case 'TIME_MILLIS': {
                result = typeof value === 'number' ? value : Number(value);
                break;
            }
            case 'TIME_MICROS': {
                result = typeof value === 'number' ? Math.floor(value / 1000) : Number(value);
                break;
            }
            case 'TIMESTAMP_MILLIS': {
                const date = new Date(value);
                result = isInvalidDate(date) ? null : date;
                break;
            }
            case 'TIMESTAMP_MICROS': {
                const date = new Date(Math.floor(Number(value) / 1000));
                result = isInvalidDate(date) ? null : date;
                break;
            }
            case 'INT_8':
            case 'INT_16':
            case 'INT_32':
            case 'UINT_8':
            case 'UINT_16':
            case 'UINT_32': {
                const num = Number(value);
                result = isInvalidNumber(num) ? null : num;
                break;
            }
            case 'INT_64':
            case 'UINT_64': {
                result = safeNumberConversion(value);
                break;
            }
            case 'JSON': {
                if (Buffer.isBuffer(value)) {
                    result = JSON.parse(value.toString('utf8'));
                } else if (typeof value === 'string') {
                    result = JSON.parse(value);
                } else {
                    result = value;
                }
                break;
            }
            case 'BSON': {
                result = value;
                break;
            }
            case 'INTERVAL': {
                result = value;
                break;
            }
            default: {
                result = value;
            }
        }

    // If no originalType, fall back to primitiveType
    } else {
        switch (schema.primitiveType) {
            case 'BOOLEAN': {
                result = Boolean(value);
                break;
            }
            case 'INT32': {
                const int32 = typeof value === 'number' ? value : Number(value);
                result = isInvalidNumber(int32) ? null : int32;
                break;
            }
            case 'INT64': {
                result = safeNumberConversion(value);
                break;
            }
            case 'INT96': {
                result = value;
                break;
            }
            case 'FLOAT':
            case 'DOUBLE': {
                const float = typeof value === 'number' ? value : Number(value);
                result = isInvalidNumber(float) ? null : float;
                break;
            }
            case 'BINARY': {
                if (Buffer.isBuffer(value)) {
                    result = value;
                } else if (typeof value === 'string') {
                    result = Buffer.from(value, 'binary');
                } else {
                    result = null;
                }
                break;
            }
            case 'FIXED_LEN_BYTE_ARRAY': {
                if (Buffer.isBuffer(value)) {
                    result = value;
                } else if (typeof value === 'string') {
                    result = Buffer.from(value);
                } else {
                    result = null;
                }
                break;
            }
            default: {
                result = null;
            }
        }
    }

    // Final validation before returning
    if (isInvalidValue(result)) {
        return null;
    }

    return result;
}

/**
 * Parses a fixed-length byte buffer containing a decimal value stored in two's complement format.
 * Handles different buffer sizes (e.g., 2, 8, 9 bytes) and applies the specified scale factor.
 * 
 * @param {Buffer} buffer - The buffer containing the decimal value in two's complement format
 * @param {number} precision - The total number of digits (before and after decimal point)
 * @param {number} scale - The number of digits after the decimal point
 * @returns {number} The parsed decimal value as a JavaScript number
 */
function parseDecimalBuffer(buffer, precision, scale) {
    // Convert the buffer to a BigInt
    let value = BigInt('0');
    for (let i = 0; i < buffer.length; i++) {
        value = (value << BigInt(8)) + BigInt(buffer[i]);
    }

    // Handle negative numbers (2's complement)
    if (buffer[0] & 0x80) {
        value = value - (BigInt(1) << BigInt(buffer.length * 8));
    }

    // Convert to decimal by dividing by 10^scale
    const divisor = BigInt(10 ** scale);
    const decimal = Number(value) / Number(divisor);

    return decimal;
}

/**
 * Safely converts numeric values to JavaScript Number type, handling BigInt and large numbers.
 * Returns string representation if number exceeds safe integer limits.
 * 
 * @param {number|bigint} value - The numeric value to convert
 * @returns {number|string} Converted number or string if number is too large
 */
function safeNumberConversion(value) {
    if (typeof value === 'bigint' || typeof value === 'number') {
        // Check if the number is too large for safe integer
        if (value > Number.MAX_SAFE_INTEGER || value < Number.MIN_SAFE_INTEGER) {
            return value.toString(); // Return as string if too large
        }
        return Number(value);
    }
    return value;
}

module.exports = {
    castParquetRecord,
    castParquetValue,
    safeNumberConversion
};