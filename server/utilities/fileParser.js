// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const Papa = require('papaparse');
const { XMLParser } = require('fast-xml-parser');
const { ParquetReader } = require('@dsnp/parquetjs');
const ExcelJS = require('exceljs');
const mammoth = require('mammoth');
const cheerio = require('cheerio');

// Fix pdf-parse FontLoader crash on Node.js v25+ (disables font face loading + canvas mock fallback)
const { setupPdfJsCompat } = require('./pdfCanvasMock');
setupPdfJsCompat();

const pdfParse = require('pdf-parse');
const pdfTableExtractor = require('pdf-table-extractor');


// Custom module for Parquet data type casting
const ptc = require('./parquetTypeCaster.js');

/**
 * Parses a file data based on its type.
 *
 * @param {Buffer} fileBuffer - The buffer containing the file data.
 * @param {string} fileType - The type of the file.
 * @param {string} fileDelimiter - The delimiter used in delimited files.
 * @param {boolean} fileHasHeaders - Indicates whether the file contains headers.
 * @returns {Object|Array} - The parsed data.
 * @throws Will throw an error if the file type is unsupported or if there is an issue parsing the file.
 */

async function parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex, extractFullText = false) {
    // Convert buffer to string for textual file types
    const fileContents = fileType === 'parquet' ? fileBuffer : fileBuffer.toString('utf-8');

    // Call respective helper function
    switch (fileType) {
        case 'json':
            return parseJSON(fileContents);

        case 'csv':
            return await parseDelimitedFile(fileContents, ',', fileHasHeaders);

        case 'delimited':
            return await parseDelimitedFile(fileContents, fileDelimiter, fileHasHeaders);

        case 'parquet':
            return await parseParquet(fileContents);

        case 'xml':
            return parseXML(fileContents);

        case 'utf8':
            return fileContents.toString('utf8');

        case 'xlsx':
        case 'xlsm': {
            return await parseExcel(fileBuffer, sheetName);
        }
        case 'docx': {
            if (extractFullText) {
                return await parseDocxFullText(fileBuffer);
            }
            return await parseDocx(fileBuffer, tableIndex, fileHasHeaders);
        }
        case 'pdf': {
            if (extractFullText) {
                return await parsePdfFullText(fileBuffer);
            }
            return await parsePdf(fileBuffer, tableIndex, fileHasHeaders);
        }
        default:
            throw new Error('Unsupported file type.');
    }
}

/**
 * Helper function to parse Excel files (.xlsx, .xlsm) and return JSON.
 * 
 * @param {Buffer} fileBuffer - The buffer containing the Excel file data.
 * @param {string} [sheetName] - Optional sheet name to parse. If not provided, uses the first sheet.
 * @returns {Promise<Array>} - Array of row objects from the sheet.
 */
async function parseExcel(fileBuffer, sheetName) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(fileBuffer);
    
    const targetSheet = sheetName && workbook.worksheets.find(ws => ws.name === sheetName)
        ? workbook.getWorksheet(sheetName)
        : workbook.worksheets[0];
    
    const jsonData = [];
    const headers = [];
    
    // Get headers from first row
    const firstRow = targetSheet.getRow(1);
    firstRow.eachCell((cell, colNumber) => {
        headers[colNumber] = cell.value;
    });
    
    // Process data rows (starting from row 2)
    targetSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return; // Skip header row
        
        const rowData = {};
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            const header = headers[colNumber];
            if (header) {
                rowData[header] = cell.value !== undefined ? cell.value : null;
            }
        });
        
        jsonData.push(rowData);
    });
    
    return jsonData;
}

/**
 * Helper function to parse DOCX files and extract tabular data from tables.
 * 
 * @param {Buffer} fileBuffer - The buffer containing the DOCX file data.
 * @param {number} [tableIndex=0] - The index of the table to extract (0-based). If not specified, extracts the first table.
 * @param {boolean} [hasHeaders=true] - Whether the first row should be treated as headers.
 * @returns {Promise<Array>} - Promise that resolves to an array of row objects.
 */
async function parseDocx(fileBuffer, tableIndex = 0, hasHeaders = true) {
    try {
        // Convert DOCX to HTML to preserve table structure
        const result = await mammoth.convertToHtml({ buffer: fileBuffer });
        const html = result.value;
        
        // Parse HTML using cheerio
        const $ = cheerio.load(html);
        const tables = $('table');
        
        if (tables.length === 0) {
            throw new Error('No tables found in the Word document');
        }
        
        if (tableIndex >= tables.length) {
            throw new Error(`Table index ${tableIndex} out of range. Document contains ${tables.length} table(s)`);
        }
        
        // Extract the specified table
        const table = tables.eq(tableIndex);
        const rows = table.find('tr');
        const jsonData = [];
        let headers = [];
        
        rows.each((rowIndex, row) => {
            const cells = $(row).find('td, th');
            const rowData = [];
            
            cells.each((cellIndex, cell) => {
                rowData.push($(cell).text().trim());
            });
            
            if (rowIndex === 0 && hasHeaders) {
                // First row is headers
                headers = rowData;
            } else {
                // Data rows
                if (!hasHeaders && rowIndex === 0) {
                    // Generate default headers if not using first row as headers
                    headers = rowData.map((_, i) => `_c${i}`);
                }
                
                const rowObject = {};
                rowData.forEach((cell, i) => {
                    const header = headers[i] || `_c${i}`;
                    rowObject[header] = cell;
                });
                jsonData.push(rowObject);
            }
        });
        
        return jsonData;
    } catch (error) {
        throw new Error(`Failed to parse DOCX file: ${error.message}`);
    }
}

/**
 * Helper function to parse DOCX files and extract full text content (for AI chat).
 * 
 * @param {Buffer} fileBuffer - The buffer containing the DOCX file data.
 * @returns {Promise<string>} - Promise that resolves to the full text content.
 */
async function parseDocxFullText(fileBuffer) {
    try {
        const result = await mammoth.extractRawText({ buffer: fileBuffer });
        return result.value;
    } catch (error) {
        throw new Error(`Failed to parse DOCX file: ${error.message}`);
    }
}

/**
 * Helper function to parse PDF files and extract tabular data.
 * Uses pdf-table-extractor for robust table detection and extraction.
 * 
 * @param {Buffer} fileBuffer - The buffer containing the PDF file data.
 * @param {number} [tableIndex=0] - The index of the table to extract (0-based).
 * @param {boolean} [hasHeaders=true] - Whether the first row should be treated as headers.
 * @returns {Promise<Array>} - Promise that resolves to an array of row objects.
 */
async function parsePdf(fileBuffer, tableIndex = 0, hasHeaders = true) {
    return new Promise((resolve, reject) => {
        try {
            // Create a temporary file path (pdf-table-extractor requires a file path)
            const fs = require('fs');
            const path = require('path');
            const os = require('os');
            
            const tempFilePath = path.join(os.tmpdir(), `temp_pdf_${Date.now()}.pdf`);
            fs.writeFileSync(tempFilePath, fileBuffer);
            
            pdfTableExtractor(tempFilePath, (result) => {
                try {
                    // Clean up temp file
                    fs.unlinkSync(tempFilePath);
                    if (!result || !result.pageTables || result.pageTables.length === 0) {
                        return reject(new Error('No tables found in the PDF document'));
                    }
                    if (tableIndex >= result.pageTables.length) {
                        return reject(new Error(`Table index ${tableIndex} out of range. Document contains ${result.pageTables.length} page(s)`));
                    }
                    const pageData = result.pageTables[tableIndex];
                    if (!pageData.tables || !Array.isArray(pageData.tables) || pageData.tables.length === 0) {
                        return reject(new Error(`No tables found on page index ${tableIndex}`));
                    }
                    // For this use case, treat the first table on the page as the main table
                    const table = pageData.tables;
                    const jsonData = [];
                    let headers = [];
                    table.forEach((row, rowIndex) => {
                        if (!Array.isArray(row)) return;
                        if (rowIndex === 0 && hasHeaders) {
                            headers = row.map(cell => String(cell).trim());
                        } else {
                            if (!hasHeaders && rowIndex === 0) {
                                headers = row.map((_, i) => `_c${i}`);
                            }
                            const rowObject = {};
                            row.forEach((cell, i) => {
                                const header = headers[i] || `_c${i}`;
                                rowObject[header] = String(cell).trim();
                            });
                            jsonData.push(rowObject);
                        }
                    });
                    resolve(jsonData);
                } catch (error) {
                    try { fs.unlinkSync(tempFilePath); } catch (cleanupError) {}
                    reject(new Error(`Failed to parse PDF table: ${error.message}`));
                }
            }, (error) => {
                try { const fs = require('fs'); fs.unlinkSync(tempFilePath); } catch (cleanupError) {}
                reject(new Error(`PDF table extraction failed: ${error}`));
            });
        } catch (error) {
            reject(new Error(`Failed to parse PDF file: ${error.message}`));
        }
    });
}

/**
 * Helper function to parse PDF files and extract full text content (for AI chat).
 * 
 * @param {Buffer} fileBuffer - The buffer containing the PDF file data.
 * @returns {Promise<string>} - Promise that resolves to the full text content.
 */
async function parsePdfFullText(fileBuffer) {
    try {
        const data = await pdfParse(fileBuffer);
        return data.text;
    } catch (error) {
        throw new Error(`Failed to parse PDF file: ${error.message}`);
    }
}

/**
 * Helper function to parse JSON files.
 * 
 * @param {string} fileContents - The contents of the JSON file.
 * @returns {Object} - The parsed JSON data.
 */
function parseJSON(fileContents) {
    // Remove BOM if present
    const cleanContent = fileContents.replace(/^\uFEFF/, '');
    return JSON.parse(cleanContent);
}

/**
 * Helper function to parse delimited files (e.g., CSV, TSV) using PapaParse.
 *
 * @param {string} fileContents - The contents of the delimited file.
 * @param {string} [fileDelimiter=','] - The delimiter used in the file. Default is ','.
 * @param {boolean} [hasHeaders=true] - Indicates if the file has headers. Default is true.
 * @returns {Promise<Array>} - A promise that resolves to the parsed file data.
 */
function parseDelimitedFile(fileContents, fileDelimiter = ',', hasHeaders = true) {
    return new Promise((resolve, reject) => {
        try {
            // Check if file is empty or only contains whitespace
            if (!fileContents.trim()) {
                resolve([]); // Resolve with an empty array for empty files
                return;
            }

            if (!hasHeaders) {
                // Get the column count from the first row
                const firstRow = fileContents.split('\n')[0];
                const columnCount = firstRow.split(fileDelimiter).length;
                const defaultHeaders = Array.from({ length: columnCount }, (_, i) => `_c${ i }`);

                // Prepend the default headers to the file content
                fileContents = `${ defaultHeaders.join(fileDelimiter) }\n${ fileContents }`;
            }

            const parseConfig = {
                delimiter: fileDelimiter,
                header: true,
                complete: function (results) {
                    resolve(results.data);
                },
                error: function (error) {
                    reject(error);
                }
            };

            // Parse the file using PapaParse with the set configuration
            Papa.parse(fileContents, parseConfig);

        } catch (error) {
            reject(error);
        }
    });
}

/**
 * Helper function to parse Parquet files.
 * 
 * @param {Buffer} fileContents - The buffer containing the Parquet file data.
 * @returns {Promise<Array>} - A promise that resolves to the parsed Parquet data.
 */
async function parseParquet(fileContents) {
    const reader = await ParquetReader.openBuffer(fileContents);
    const cursor = reader.getCursor();
    const records = [];

    let record = null;
    while (record = await cursor.next()) {
        records.push(ptc.castParquetRecord(record, reader.schema));
    }

    await reader.close();
    return records;
}

/**
 * Helper function to parse an XML file and convert it into a flattened JSON format.
 * 
 * @param {string} fileContents - The contents of the XML file.
 * @returns {Array} - An array of flattened JSON objects representing the XML data.
 */
function parseXML(fileContents) {
    // Configure and parse the XML data to JSON using fast-xml-parser
    const parser = new XMLParser({
        ignoreAttributes: false,  // This will include all attributes
        attributeNamePrefix: "",  // Remove the "@" prefix in attribute names
        removeNSPrefix: true,     // Remove namespace prefix from tags and attributes
        parseTagValue: false      // Parse tag value as string
    });

    const jsonObj = parser.parse(fileContents);

    // If the JSON has a property with '?xml', remove it
    if (jsonObj['?xml']) {
        delete jsonObj['?xml'];
    }

    // Flatten the JSON
    const flattenedJsonArray = flattenJSON(jsonObj);

    return flattenedJsonArray;
}

/**
 * Helper function to flatten a nested JSON object into an array of single-level objects with dot-separated keys.
 * 
 * @param {Object|Array} data - The JSON object or array to be flattened.
 * @returns {Array} - An array of flattened JSON objects.
 */
function flattenJSON(data) {
    // Helper function for recursion
    function recursiveHelper(item, parentObjs, prefix) {
        // Case #1: item is an array, need to fork then combine
        if (Array.isArray(item)) {
            // Start with an empty current object list
            const currentObjs = [];

            // Iterate through each element
            for (const element of item) {
                // Copy parent objects then make recursive call
                const parentObjsCopy = JSON.parse(JSON.stringify(parentObjs));
                const childObjs = recursiveHelper(element, parentObjsCopy, prefix);
                
                // Add new child objects to current objects array
                for (const co of childObjs) {
                    currentObjs.push(co);
                }
            }

            return currentObjs;

        // Case #2: item is an object, need to add new keys
        } else if (typeof item === 'object' && item !== null) {
            // Initialize current objects to parent ones
            let currentObjs = parentObjs;

            // Iterate through object keys
            const keys = Object.keys(item);
            for (const key of keys) {
                const newPrefix = prefix ? `${ prefix }.${ key }` : key;

                if (Array.isArray(item[key]) || (typeof item[key] === 'object' && item[key] !== null)) {
                    // Recursively process array or object
                    const childObjs = recursiveHelper(item[key], currentObjs, newPrefix);
                    currentObjs = childObjs;

                } else {
                    // Otherwise, add prefix to the current objects
                    currentObjs.map((x) => x[newPrefix] = item[key]);
                }
            }

            return currentObjs;
        
        // Case #3: handle primitive values if necessary
        } else {
            // Initialize current objects to parent ones
            const currentObjs = parentObjs;

            // Add prefix to the current objects
            currentObjs.map((x) => x[prefix] = item);

            return currentObjs;
        }
    }

    // Start the recursion with the initial data
    const results = recursiveHelper(data, [{}], '');
    return results;
}

/**
 * Extract metadata about document structure (tables, rows, headers).
 * Used for data store analysis to help AI make informed decisions.
 * @param {Buffer} fileBuffer - The buffer containing the file data
 * @param {string} fileType - File type (docx or pdf)
 * @returns {Promise<Object>} Metadata about document structure
 */
async function extractDocumentMetadata(fileBuffer, fileType) {
    if (fileType === 'docx') {
        return await extractDocxMetadata(fileBuffer);
    } else if (fileType === 'pdf') {
        return await extractPdfMetadata(fileBuffer);
    }
    return null;
}

/**
 * Extract structural metadata from Word documents.
 * @param {Buffer} fileBuffer - The buffer containing the DOCX file data
 * @returns {Promise<Object>} Metadata including table count and table details
 */
async function extractDocxMetadata(fileBuffer) {
    try {
        const result = await mammoth.convertToHtml({ buffer: fileBuffer });
        const $ = cheerio.load(result.value);
        const tables = $('table');
        
        const tableMetadata = [];
        tables.each((idx, table) => {
            const rows = $(table).find('tr');
            const firstRow = $(rows.eq(0)).find('td, th');
            const lastRow = $(rows.eq(rows.length - 1)).find('td, th');
            
            // Get first row values
            const firstRowValues = [];
            firstRow.each((i, cell) => firstRowValues.push($(cell).text().trim()));
            
            // Get last row values
            const lastRowValues = [];
            lastRow.each((i, cell) => lastRowValues.push($(cell).text().trim()));
            
            tableMetadata.push({
                tableIndex: idx,
                rowCount: rows.length,
                columnCount: firstRowValues.length,
                firstRow: firstRowValues,
                lastRow: lastRowValues
            });
        });
        
        return {
            fileType: 'docx',
            tableCount: tables.length,
            tables: tableMetadata
        };
    } catch (error) {
        console.error('Error extracting DOCX metadata:', error);
        return { fileType: 'docx', tableCount: 0, tables: [] };
    }
}

/**
 * Extract structural metadata from PDF documents.
 * @param {Buffer} fileBuffer - The buffer containing the PDF file data
 * @returns {Promise<Object>} Metadata including table count and table details
 */
async function extractPdfMetadata(fileBuffer) {
    return new Promise((resolve) => {
        try {
            const fs = require('fs');
            const path = require('path');
            const os = require('os');
            
            const tempFilePath = path.join(os.tmpdir(), `temp_pdf_meta_${Date.now()}.pdf`);
            fs.writeFileSync(tempFilePath, fileBuffer);
            
            pdfTableExtractor(tempFilePath, (result) => {
                try {
                    fs.unlinkSync(tempFilePath);
                    
                    if (!result || !result.pageTables || result.pageTables.length === 0) {
                        return resolve({ fileType: 'pdf', tableCount: 0, tables: [] });
                    }
                    
                    const tableMetadata = result.pageTables.map((pageData, pageIdx) => {
                        if (!pageData.tables || pageData.tables.length === 0) return null;
                        
                        const table = pageData.tables;
                        return {
                            tableIndex: pageIdx,
                            rowCount: table.length,
                            columnCount: table[0]?.length || 0,
                            firstRow: table[0] || [],
                            lastRow: table[table.length - 1] || []
                        };
                    }).filter(t => t !== null);
                    
                    resolve({
                        fileType: 'pdf',
                        tableCount: tableMetadata.length,
                        tables: tableMetadata
                    });
                } catch (error) {
                    try { fs.unlinkSync(tempFilePath); } catch (e) {}
                    resolve({ fileType: 'pdf', tableCount: 0, tables: [] });
                }
            }, (error) => {
                try { const fs = require('fs'); fs.unlinkSync(tempFilePath); } catch (e) {}
                resolve({ fileType: 'pdf', tableCount: 0, tables: [] });
            });
        } catch (error) {
            console.error('Error extracting PDF metadata:', error);
            resolve({ fileType: 'pdf', tableCount: 0, tables: [] });
        }
    });
}

module.exports = {
    parseFileData,
    extractDocumentMetadata
};