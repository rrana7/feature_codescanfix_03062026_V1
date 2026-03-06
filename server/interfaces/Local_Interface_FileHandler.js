// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const fs = require('fs');
const path = require('path');
const Papa = require('papaparse');

const { ParquetWriter, ParquetSchema } = require('@dsnp/parquetjs');
const { XMLBuilder } = require('fast-xml-parser');
const archiver = require('archiver');
const PDFDocument = require('pdfkit');
const moment = require('moment');
const ExcelJS = require('exceljs');


// Import utility to handle files
const fp = require('../utilities/fileParser.js');

// Import utility to type cast Parquet data
const ptc = require('../utilities/parquetTypeCaster.js');

// Define the relative path for temp files
const tempDirectory = path.join(__dirname, '../temp');

// List of allowable directories
const allowedDirectories = ['../uploads', '../downloads', '../databases', '../temp'];

/**
 * Validates and sanitizes a file path to prevent path traversal attacks.
 *
 * @param {string} filePath - The file path to validate and sanitize.
 * @returns {string} - The sanitized file path.
 * @throws Will throw an error if the file path is invalid or attempts path traversal.
 */
function validateAndSanitizeFilePath(filePath) {
    // Resolve the file path to an absolute path
    const resolvedPath = path.resolve(filePath);

    // Ensure the resolved path starts with the allowed directories
    const allowedPaths = allowedDirectories.map((x) => path.resolve(__dirname, x));
    const isAllowed = allowedPaths.some(dir => resolvedPath.startsWith(dir));

    if (!isAllowed) {
        throw new Error('Invalid file path. Path traversal is not allowed.');
    }

    // Sanitize the file path to prevent path traversal attempts
    const sanitizedPath = path.normalize(resolvedPath).replace(/^(\.\.(\/|\\|$))+/, '');

    return sanitizedPath;
}

/**
 * Reads a file and returns its contents as a buffer.
 *
 * @param {string} filePath - The path to the file to be read.
 * @returns {Buffer} - The file contents as a buffer.
 * @throws Will throw an error if there is an issue reading the file.
 */
function readFileBuffer(filePath) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    const fileContents = fs.readFileSync(sanitizedFilePath);
    return fileContents;
}


/**
 * Reads and parses a file based on its type.
 *
 * @param {string} filePath - The path to the file to be read.
 * @param {string} fileType - The type of the file.
 * @param {string} fileDelimiter - The delimiter used in delimited files.
 * @param {boolean} fileHasHeaders - Indicates whether the file contains headers.
 * @returns {Object|Array} - The parsed data.
 * @throws Will throw an error if the file type is unsupported or if there is an issue parsing the file.
 */
async function readFileData(filePath, fileType, fileDelimiter, fileHasHeaders) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    const fileContents = fs.readFileSync(sanitizedFilePath);
    return await fp.parseFileData(fileContents, fileType, fileDelimiter, fileHasHeaders);
}

/**
 * Ensures that a directory exists. If the directory structure does not exist, it is created.
 * 
 * @param {string} dirPath - The path of the directory to create.
 */
function ensureDirectoryExistsSync(dirPath) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedDirPath = validateAndSanitizeFilePath(dirPath);
    if (!fs.existsSync(sanitizedDirPath)) {
        fs.mkdirSync(sanitizedDirPath, { recursive: true });
        console.log(`Directory created: ${sanitizedDirPath}`);
    } else {
        console.log(`Directory already exists: ${sanitizedDirPath}`);
    }
}

/**
 * Writes buffer data to the specified file path after validating the path.
 *
 * @param {string} filePath - The path of the file to write.
 * @param {Buffer} bufferData - The buffer data to write to the file.
 * @throws Will throw an error if the file path is invalid or if there is an issue writing the file.
 */
function writeFileBuffer(filePath, bufferData) {
    try {
        // Validate and sanitize the file path
        const sanitizedFilePath = validateAndSanitizeFilePath(filePath);

        // Write the buffer data to the file
        fs.writeFileSync(sanitizedFilePath, bufferData);

    } catch (err) {
        console.error(`Error writing file to ${filePath}:`, err.message);
        throw new Error(`Failed to write file: ${err.message}`);
    }
}

/**
 * Writes JSON data to a file in the specified format.
 * 
 * @param {string} dirPath - The directory where the file will be saved.
 * @param {string} fileName - The name of the file to save.
 * @param {Object|Array} data - The JSON data to be saved.
 * @param {string} format - The format of the file ('json', 'csv', 'parquet').
 * @returns {string} - The path to the saved file.
 * @throws Will throw an error if the format is unsupported or if there is an issue saving the file.
 */
async function writeFileData(dirPath, fileName, data, format, fileDelimiter, options) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedDirPath = validateAndSanitizeFilePath(dirPath);
    const filePath = path.join(sanitizedDirPath, fileName);
    let fileType;

    switch (format) {
        case 'json': {
            writeJSONFile(filePath, data);
            fileType = 'text/plain;charset=utf-8';
            break;
        }
        case 'delimited': {
            writeDelimitedFile(filePath, data, fileDelimiter);
            fileType = 'text/csv;charset=utf-8';
            break;
        }
        case 'csv': {
            writeDelimitedFile(filePath, data, ',');
            fileType = 'text/csv;charset=utf-8';
            break;
        }
        case 'parquet': {
            await writeParquetFile(filePath, data);
            fileType = 'application/octet-stream';
            break;
        }
        case 'xml': {
            writeXMLFile(filePath, data);
            fileType = 'text/xml';
            break;
        }
        case 'yml':
        case 'yaml': {
            writeYAMLFile(filePath, data);
            fileType = 'text/yaml;charset=utf-8';
            break;
        }
        case 'py':
        case 'pyspark': {
            writePySparkFile(filePath, data);
            fileType = 'text/python;charset=utf-8';
            break;
        }        
        case 'md': {
            writeMarkDownFile(filePath, data);
            fileType = 'text/markdown;charset=utf-8';
            break
        }  
        case 'js': {
            writeJavaScriptFile(filePath, data);
            fileType = 'application/javascript;charset=utf-8';
            break;
        }     
        case 'pdf': {
            await writePDFFile(filePath, data);
            fileType = 'application/pdf';
            break;
        }   
        case 'dmn':
        case 'bpmn': {
            await writeBPMNFile(filePath, data, sanitizedDirPath);
            fileType = '';
            break;
        }
        case 'properties':
            await writeEnvFile(filePath, data);
            break;
        case 'excel': {
            await writeExcelFile(filePath, data);
            fileType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            break;
        }
        case 'xlsx': {
            await writeExcelFile(filePath, data, options?.excelSheetName);
            fileType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            break;
        }
        default: {
            throw new Error('Unsupported format.');
        }
    }

    return { filePath, fileType, fileName };
}

/**
 * Helper function to write JSON data to an Excel (.xlsx) file using ExcelJS.
 * Supports named sheets and multi-sheet workbooks. If the file already exists,
 * the new sheet is appended to the existing workbook instead of overwriting it.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {Array|Object} data - The data to be saved (array of objects recommended).
 * @param {string} [sheetName='Sheet1'] - The name of the Excel sheet to write to.
 */
async function writeExcelFile(filePath, data, sheetName) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    
    // Determine the sheet name, defaulting to 'Sheet1'
    const targetSheetName = sheetName || 'Sheet1';
    
    let workbook;
    
    // If the file already exists, load it so we can append a new sheet
    // This allows multiple output nodes to write different sheets to the same workbook
    if (fs.existsSync(sanitizedFilePath)) {
        try {
            workbook = new ExcelJS.Workbook();
            await workbook.xlsx.readFile(sanitizedFilePath);
            
            // If a sheet with this name already exists, remove it so we can write fresh data
            const existingSheet = workbook.getWorksheet(targetSheetName);
            if (existingSheet) {
                workbook.removeWorksheet(existingSheet.id);
            }
        } catch (readError) {
            // If the existing file is corrupted or unreadable, start with a fresh workbook
            workbook = new ExcelJS.Workbook();
        }
    } else {
        workbook = new ExcelJS.Workbook();
    }
    
    const worksheet = workbook.addWorksheet(targetSheetName);
    
    // Convert data to array if it isn't already
    const dataArray = Array.isArray(data) ? data : [data];
    
    if (dataArray.length > 0) {
        // Add column headers based on the first object's keys
        const headers = Object.keys(dataArray[0]);
        worksheet.columns = headers.map(header => ({ header, key: header }));
        
        // Add data rows
        dataArray.forEach(row => {
            worksheet.addRow(row);
        });
    }
    
    // Generate the Excel file as a buffer and write to file
    const excelBuffer = await workbook.xlsx.writeBuffer();
    fs.writeFileSync(sanitizedFilePath, excelBuffer);
}

/**
 * Helper function to write YAML data to a YAML file.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {Object|Array} data - The YAML data to be saved.
 */
function writeYAMLFile(filePath, data) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    fs.writeFileSync(sanitizedFilePath, data, 'utf8');
}

/**
 * Helper function to write PySpark data to a PySpark file.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {Object|Array} data - The YAML data to be saved.
 */
function writePySparkFile(filePath, data) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    fs.writeFileSync(sanitizedFilePath, data, 'utf8');
}

/**
 * Helper function to write JavaScript data to a JavaScript file.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {string} data - The JavaScript code to be saved.
 */
function writeJavaScriptFile(filePath, data) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    fs.writeFileSync(sanitizedFilePath, data, 'utf8');
}

/**
 * Helper function to write JSON data to a JSON file.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {Object|Array} data - The JSON data to be saved.
 */
function writeJSONFile(filePath, data) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    fs.writeFileSync(sanitizedFilePath, JSON.stringify(data, null, 2));
}

/**
 * Helper function to write JSON data to a delimited file.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {Array} data - The JSON data to be saved.
 * @param {string} fileDelimiter - The delimiter to use in the file.
 */
function writeDelimitedFile(filePath, data, fileDelimiter = ',') {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    const csv = Papa.unparse(data, { delimiter: fileDelimiter });
    fs.writeFileSync(sanitizedFilePath, csv);
}

/**
 * Helper function to write JSON data to a Parquet file.
 * 
 * @param {string} filePath - The path to the file to save.
 * @param {Array} data - The JSON data to be saved.
 */
async function writeParquetFile(filePath, data) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    
    // Remove any existing files before recreating
    if (fs.existsSync(sanitizedFilePath)) {
        cleanUpFile(sanitizedFilePath);
    }

    const schema = inferParquetSchema(data);
    const writer = await ParquetWriter.openFile(schema, sanitizedFilePath);

    for (const row of data) {
        const castRow = ptc.castParquetRecord(row, schema);
        await writer.appendRow(castRow);
    }

    await writer.close();
}

/**
 * Infer the Parquet schema from the JSON data.
 * 
 * @param {Object[]} data - The JSON data to infer the schema from.
 * @returns {ParquetSchema|null} - The inferred Parquet schema or null if data is empty.
 */
function inferParquetSchema(data) {
    /**
     * Helper function to check if a string is a valid date
     * @param {string} dateStr - String to check
     * @returns {boolean} - True if valid date
     */
    function isValidDate(dateStr) {
        // If it's just a number string, return false
        if (/^\d+$/.test(dateStr)) {
            return false;
        }
    
        // Common date formats
        const datePatterns = [
            /^\d{4}-\d{2}-\d{2}$/, // YYYY-MM-DD
            /^\d{2}\/\d{2}\/\d{4}$/, // MM/DD/YYYY or DD/MM/YYYY
            /^\d{4}\/\d{2}\/\d{2}$/, // YYYY/MM/DD
            /^\d{2}-\d{2}-\d{4}$/ // MM-DD-YYYY or DD-MM-YYYY
        ];
    
        // If string doesn't match any date pattern, return false
        if (!datePatterns.some(pattern => pattern.test(dateStr))) {
            return false;
        }
    
        // Final validation with Date object
        const date = new Date(dateStr);
        return date instanceof Date && !isNaN(date);
    }
    
    /**
     * Helper function to check if a string is a valid timestamp
     * @param {string} str - String to check
     * @returns {boolean} - True if valid timestamp
     */
    function isTimestamp(str) {
        return /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(str);
    }

    /**
     * Helper function to detect array type
     * @param {Array} arr - Array to check
     * @returns {Object} - Parquet type definition for array
     */
    function inferArrayType(arr) {
        if (arr.length === 0) return { type: 'UTF8', optional: true };
        
        const firstElement = arr[0];
        const elementType = inferFieldType(firstElement);
        return {
            type: 'LIST',
            optional: true,
            repeated: false,
            fields: {
                list: {
                    type: elementType.type,
                    optional: true
                }
            }
        };
    }

    /**
     * Helper function to infer field type
     * @param {any} value - Value to check
     * @returns {Object} - Parquet type definition
     */
    function inferFieldType(value) {
        if (value === null || value === undefined || (typeof value === 'number' && (isNaN(value) || !isFinite(value)))) {
            return { type: '', optional: true };
        }

        switch (typeof value) {
            case 'string': {
                if (isTimestamp(value)) {
                    return { type: 'TIMESTAMP_MILLIS', optional: true };
                }
                if (isValidDate(value)) {
                    return { type: 'DATE', optional: true };
                }
                return { type: 'UTF8', optional: true };
            }

            case 'number': {
                if (Number.isInteger(value)) {
                    if (value > 2147483647 || value < -2147483648) {
                        return { type: 'INT64', optional: true };
                    }
                    return { type: 'INT32', optional: true };
                }
                return { type: 'DOUBLE', optional: true };
            }

            case 'boolean': {
                return { type: 'BOOLEAN', optional: true };
            }

            case 'object': {
                if (Array.isArray(value)) {
                    return inferArrayType(value);
                }
                if (value instanceof Date) {
                    return { type: 'TIMESTAMP_MILLIS', optional: true };
                }
                const nestedSchema = {};
                for (const key in value) {
                    if (Object.prototype.hasOwnProperty.call(value, key)) {
                        nestedSchema[key] = inferFieldType(value[key]);
                    }
                }
                return {
                    type: 'GROUP',
                    optional: true,
                    fields: nestedSchema
                };
            }

            default: {
                return { type: 'UTF8', optional: true };
            }
        }
    }

    const schemaDefinition = {};

    // Loop over each row and build schema
    for (const row of data) {
        for (const key in row) {
            if (Object.prototype.hasOwnProperty.call(row, key)) {
                const fieldType = inferFieldType(row[key]);
                if (schemaDefinition[key] && schemaDefinition[key].type) {
                    if (schemaDefinition[key].type !== fieldType.type) {
                        // If the data type doesn't match, set it to UTF8
                        schemaDefinition[key].type = 'UTF8';
                    }
                } else {
                    schemaDefinition[key] = fieldType;
                }
            }
        }
    }

    // Set any columns where everything is blank to UTF8
    for (const key in schemaDefinition) {
        if (!schemaDefinition[key].type) {
            schemaDefinition[key].type = 'UTF8';
        }
    }

    return new ParquetSchema(schemaDefinition);
}

/**
 * Helper function to convert a JSON to an XML string and write it to a specified file.
 *
 * @param {string} filePath - The path to the file where the XML should be saved.
 * @param {Object} data - The JSON object that will be converted to XML.
 * @output None. Writes the XML string to the file specified by filePath.
 */
function writeXMLFile(filePath, data) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);

    // Configure options for the XMLBuilder
    const options = {
      attributeNamePrefix: "@_",   // Prefix for attributes in JSON
      textNodeName: "#text",       // key for text node
      ignoreAttributes: false,     // If true, attributes of JSON root ignored, else by default attributes will appear
      cdataTagName: "__cdata",     // Tag to define text with cdata (Useful in Web Content - e.g., <script> tag in HTML)
      format: true                 // Pretty print the output XML
    };
  
    // Initialize the XMLBuilder
    const builder = new XMLBuilder(options);
  
    // Convert JSON to XML
    const xml = builder.build({ rows: { row: data } });
  
    // Write the XML string to the specified file
    fs.writeFileSync(sanitizedFilePath, xml, 'utf8');
}

/**
 * Writes a PDF file containing project documentation with all dataflows and node details
 * @param {string} dirPath - The directory path where the PDF should be saved
 * @param {string} fileName - The name of the PDF file
 * @param {Object} data - The documentation data including project info, dataflows, and node documentation
 * @returns {Promise<void>} - A promise that resolves when the PDF has been written
 */
async function writeFlowDocumentation(dirPath, fileName, data) {
    // Validate and sanitize the file path
    const sanitizedDirPath = validateAndSanitizeFilePath(dirPath);
    const filePath = path.join(sanitizedDirPath, fileName);

    return new Promise((resolve, reject) => {
        // Initialize PDF document with landscape orientation and margins
        const doc = new PDFDocument({
            layout: 'landscape',
            margins: {
                top: 40,
                bottom: 40,
                left: 40,
                right: 40
            },
            autoFirstPage: true,
            size: 'A4'
        });

        // Setup document metadata
        const title = data.projectName ? `${data.projectName} Project Documentation` : `${data.flowName} Documentation`;
        doc.info.Title = title;
        doc.info.Author = 'KPMG LLP';
        doc.info.Subject = 'Project Documentation';

        // Setup file stream
        const stream = fs.createWriteStream(filePath);
        stream.on('finish', resolve);
        stream.on('error', reject);
        doc.pipe(stream);

        // Define color palette for document
        const colors = {
            navy: '#000080',
            darkBlue: '#00008B',
            lightBlue: '#F5F8FA',
            black: '#000000',
            gray: '#808080',
            lightGray: '#D3D3D3',
            white: '#FFFFFF',
            green: '#008000',
            red: '#FF0000'
        };

        // ===== Header Section =====
        doc.font('Helvetica-Bold')
           .fontSize(14)
           .fillColor(colors.navy)
           .text(data.projectName, { align: 'center' });

        // Add project metadata
        doc.moveDown(0.5)
           .fontSize(10)
           .fillColor(colors.darkBlue)
           .text(`Project Type: ${data.projectType === 'etl' ? 'ETL' : 'Rules'}`, { align: 'center' })
           .text(`Project Version: ${data.projectVersion}`, { align: 'center' })
           .text(`Generated On: ${moment().format('MMMM D, YYYY h:mm A')}`, { align: 'center' });

        // ===== Project Summary Section (for project-level docs) =====
        if (data.projectSummary) {
            doc.moveDown(1)
               .fontSize(12)
               .fillColor(colors.navy)
               .text('Project Overview', { align: 'left' });

            doc.moveDown(0.5)
               .font('Helvetica')
               .fontSize(9)
               .fillColor(colors.black)
               .text(data.projectSummary, { align: 'justify' });
        }

        // ===== Key Observations Section (for project-level docs) =====
        if (data.keyObservations) {
            doc.moveDown(1)
               .fontSize(12)
               .fillColor(colors.navy)
               .text('Key Observations', { align: 'left' });

            doc.moveDown(0.5)
               .font('Helvetica')
               .fontSize(9)
               .fillColor(colors.black)
               .text(data.keyObservations, { align: 'justify' });
        }

        // Handle both single-flow and project-level documentation
        const dataFlows = data.dataFlowDocumentation || [{ 
            flowName: data.flowName, 
            flowDescription: data.flowDescription,
            nodes: data.nodeDocumentation 
        }];

        // Process each dataflow
        dataFlows.forEach((flowDoc, flowIndex) => {
            // Add page break between flows (except for first)
            if (flowIndex > 0) {
                doc.addPage();
            }

            // ===== Flow Section =====
            doc.moveDown(1)
               .fontSize(12)
               .fillColor(colors.navy)
               .text(flowDoc.flowName, { align: 'left' });

            // Add flow description
            doc.moveDown(0.5)
               .font('Helvetica')
               .fontSize(9)
               .fillColor(colors.black)
               .text(flowDoc.flowDescription, { align: 'left' });

        // ===== Node Documentation Section =====
        doc.moveDown(1.5)
           .font('Helvetica-Bold')
           .fontSize(12)
           .fillColor(colors.navy)
           .text('Node Documentation', { align: 'left' });

        // Add table description
        doc.moveDown(0.5)
           .font('Helvetica')
           .fontSize(8)
           .fillColor(colors.black)
           .text('The following table details each node in the flow, including its configuration and relationships with other nodes. Each row represents a distinct processing step, showing how data flows through the system and is transformed.', 
                 { align: 'justify' });

        // ===== Table Configuration =====
        // Define table structure
        const headers = ['Name', 'Type', 'Description', 'Logic Overview'];
        const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        const pageHeight = doc.page.height - doc.page.margins.top - doc.page.margins.bottom; // Account for footer
        
        // Calculate column widths as percentages of page width
        const colWidths = [
            pageWidth * 0.15,  // Name
            pageWidth * 0.15,  // Type
            pageWidth * 0.35,  // Description
            pageWidth * 0.35   // Logic Overview
        ];

        // Initialize table positioning
        const startX = doc.page.margins.left;
        let startY = doc.y + 10;

        /**
         * Calculates required height for a row based on its content
         * @param {Array} texts - Array of text content for each cell
         * @param {Array} widths - Array of column widths
         * @returns {number} - Required row height
         */
        const calculateRowHeight = (texts, widths) => {
            doc.fontSize(7)
               .font('Helvetica'); // Set font and size

            let maxHeight = 40; // Minimum row height
            texts.forEach((text, i) => {
                if (text) {
                    const width = widths[i] - 6;
                    const height = doc.heightOfString(text, { width });
                    maxHeight = Math.max(maxHeight, height + 10);
                }
            });
            return maxHeight;
        };

        /**
         * Draws borders around a table cell
         */
        const drawCellBorders = (x, y, width, height) => {
            doc.strokeColor(colors.lightGray)
               .lineWidth(0.5)
               .rect(x, y, width, height)
               .stroke();
        };

        /**
         * Adds footer to current page
         */
        const addFooter = () => {
            const currentYear = new Date().getFullYear();
            const footerText = `© ${currentYear} KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.`;
                        
            // Position footer 25pts from bottom if space allows, otherwise 25pts below content
            const footerY = Math.max(
                doc.page.height - doc.page.margins.bottom - 10,  // Preferred position (10pts from bottom)
                startY + 25  // Fallback position (25pts below content)
            );

            doc.fontSize(6)
            .fillColor(colors.gray)
            .text(footerText, 
                  doc.page.margins.left, 
                  footerY,
                  { 
                      width: pageWidth,
                      align: 'center'  // Center align the text
                  });
        };

        /**
         * Draws the table headers with background and borders
         */
        const drawTableHeaders = () => {
            // Draw header background
            doc.fillColor(colors.navy)
               .rect(startX, startY, pageWidth, 20)
               .fill();

            // Draw header text
            let currentX = startX;
            doc.font('Helvetica-Bold')
               .fontSize(8)
               .fillColor(colors.white);

            headers.forEach((header, i) => {
                drawCellBorders(currentX, startY, colWidths[i], 20);
                doc.text(header, 
                        currentX + 3, 
                        startY + 6, 
                        { 
                            width: colWidths[i] - 6,
                            align: 'left'
                        });
                currentX += colWidths[i];
            });

            // Increment start to be below headers
            startY += 20;
        };

        /**
         * Adds a new page with headers
         */
        const addNewPage = () => {
            doc.addPage();
            startY = doc.page.margins.top;
            drawTableHeaders();
        };

        // ===== Draw Table =====
        // Draw initial headers
        drawTableHeaders();

        // Draw table rows for current flow's nodes
        const nodes = flowDoc.nodes || [];
        nodes.forEach((node, index) => {
            const rowTexts = [
                node.name || '',
                node.type || '',
                node.description || '',
                node.logicOverview || ''
            ];

            const rowHeight = calculateRowHeight(rowTexts, colWidths);

            // Check if new page needed
            if (startY + rowHeight > pageHeight) {
                addNewPage();
            }

            // Draw alternating row backgrounds
            if (index % 2 === 0) {
                doc.fillColor(colors.lightBlue)
                   .rect(startX, startY, pageWidth, rowHeight)
                   .fill();
            }

            // Draw row content
            let currentX = startX;
            rowTexts.forEach((text, i) => {
                drawCellBorders(currentX, startY, colWidths[i], rowHeight);
                
                doc.font('Helvetica')
                   .fontSize(7)
                   .fillColor(colors.black)
                   .text(text, 
                        currentX + 3, 
                        startY + 3, 
                        { 
                            width: colWidths[i] - 6,
                            align: 'left'
                        });
                currentX += colWidths[i];
            });

            startY += rowHeight;

            // Add footer on last node of last flow
            if (flowIndex === dataFlows.length - 1 && index === nodes.length - 1) {
                addFooter();
            }
        });
    }); // End dataFlows.forEach

        // Finalize document
        doc.end();
    });
}

/**
 * Function to cleanup the uploaded file after parsing.
 * 
 * @param {string} filePath - The path to the file to be deleted.
 * @throws Will throw an error if there is an issue deleting the file.
 */
function cleanUpFile(filePath) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    fs.unlinkSync(sanitizedFilePath);
}

/**
 * Cleans (deletes) all files in the specified directory, optionally excluding a specific file.
 * 
 * @param {string} dirPath - The path to the directory to clean.
 * @param {string} [excludeFileName] - The name of the file to exclude from deletion (optional).
 * @throws Will throw an error if there is an issue reading or deleting files.
 */
function cleanUpDirectory(dirPath, excludeFileName) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedDirPath = validateAndSanitizeFilePath(dirPath);

    try {
        // Read the contents of the directory
        const files = fs.readdirSync(sanitizedDirPath);

        // Iterate over the files and delete each one, except for the excluded file (if specified)
        for (const file of files) {
            if (excludeFileName && file === excludeFileName) {
                continue; // Skip the excluded file
            }

            // Validate that the input file path is within the allowable list to avoid unauthorized resource access
            const filePath = validateAndSanitizeFilePath(path.join(sanitizedDirPath, file));
            
            // Ensure that we are only deleting files, not directories
            const stat = fs.statSync(filePath);
            if (stat.isFile()) {
                fs.unlinkSync(filePath);
            }
        }

    } catch (error) {
        console.error(`Error cleaning directory '${sanitizedDirPath}':`, error);
        throw error;
    }
}

/**
 * Helper function to zip a file or directory and remove the original.
 *
 * @param {string} zipFileName - The name of the zip file to be created.
 * @param {string} zipDataPath - The path to the file or directory to be zipped.
 * @returns {Promise<Object>} - A promise that resolves to an object containing the path, name, and type of the zip file.
 */
async function zipFileData(zipFileName, zipDataPath) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedZipDataPath = validateAndSanitizeFilePath(zipDataPath);

    // Zipping a file or directory?
    const isZippingDirectory = fs.statSync(sanitizedZipDataPath).isDirectory();

    // Determine target path and validate that within the allowable list to avoid unauthorized resource access
    const tempZipFilePath = validateAndSanitizeFilePath(path.join(tempDirectory, zipFileName));
    const finalZipFilePath = validateAndSanitizeFilePath(isZippingDirectory ? path.join(sanitizedZipDataPath, zipFileName) : path.join(path.dirname(sanitizedZipDataPath), zipFileName));

    return new Promise((resolve, reject) => {
        const output = fs.createWriteStream(tempZipFilePath);

        const archive = archiver('zip', {
            zlib: { level: 9 } // Sets the compression level.
        });

        output.on('close', () => {
            try {
                // Clean up the original file or directory after zipping
                if (isZippingDirectory) {
                    cleanUpDirectory(sanitizedZipDataPath);
                } else {
                    cleanUpFile(sanitizedZipDataPath);
                }

                // Move the ZIP file to the desired location
                fs.renameSync(tempZipFilePath, finalZipFilePath);
                
            } catch (cleanupError) {
                console.error('Error deleting original file or directory:', cleanupError);
                return reject(cleanupError);
            }
            resolve({ filePath: finalZipFilePath, fileName: zipFileName, fileType: 'application/zip' });
        });

        archive.on('error', (err) => {
            console.error('Error creating archive');
            reject(err);
        });

        // Pipe archive data to the file
        archive.pipe(output);

        // Append the file or directory to the archive
        if (isZippingDirectory) {
            archive.directory(sanitizedZipDataPath, false);
        } else {
            archive.file(sanitizedZipDataPath, { name: path.basename(sanitizedZipDataPath) });
        }

        // Finalize the archive (i.e., we are done appending files but streams have to finish yet)
        archive.finalize();
    });
}

/**
 * Writes a markdown file containing project change logs.
 * @param {string} filePath - The path where the markdown file is to be written.
 * @param {Array<Object>} logs - An array of log objects containing change details.
 * @returns {string} - The content written to the markdown file if logs are present; otherwise, undefined.
 */
function writeMarkDownFile(filePath, logs) {
    if (logs.length > 0) {
        let fileString = '## Project Details \n\nName: ' + logs[0].projectName + '\nVersion: ' + logs[0].projectVersion + '\n\n## Change Log';
        logs.forEach((log) => {
            fileString += '\n';
            fileString += 'Dataflow Name: ' + log.dataFlowName + '\n';
            fileString += 'User Id: ' + log.user + '\n';
            fileString += 'JIRA Issue: ' + (log.jiraId ? log.jiraId : '') + '\n';
            fileString += 'Comments: ' + (log.comments ? log.comments : '') + '\n';
            fileString += 'Timestamp: ' + new Date(log.createdAt).toLocaleString() + '\n';
        });
        const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
        fs.writeFileSync(sanitizedFilePath, fileString,)
        return fileString;
    }
}

/**
 * Writes BPMN data to a specified file, optionally creating the directory if necessary.
 * @param {string} filePath - The complete path where the BPMN file will be written.
 * @param {string|Buffer} data - The BPMN data to be written to the file. Can be a string or a Buffer.
 * @param {string} [folderName] - Optional. The name of the folder where the file will be stored. 
 * If provided and the folder does not exist, it will be created.
 */
function writeBPMNFile(filePath, data, folderName) {
    if(folderName) {
        const folderExists = fs.existsSync(folderName);
        if(!folderExists) fs.mkdirSync(folderName);
    }
    fs.writeFileSync(filePath, data);
}

/**
 * Cleans (deletes) all files and folders in the specified directory, optionally excluding a specific file.
 * 
 * @param {string} dirPath - The path to the directory to clean.
 * @param {string} [excludeFileName] - The name of the file to exclude from deletion (optional).
 * @throws Will throw an error if there is an issue reading or deleting files.
 */
function cleanUpFolders(dirPath, excludeFileName) {
    // Validate that the input file path is within the allowable list to avoid unauthorized resource access
    const sanitizedDirPath = validateAndSanitizeFilePath(dirPath);

    try {
        // Read the contents of the directory
        const files = fs.readdirSync(sanitizedDirPath);

        // Iterate over the files and delete each one, except for the excluded file (if specified)
        for (const file of files) {
            if (excludeFileName && file === excludeFileName) {
                continue; // Skip the excluded file
            }

            // Validate that the input file path is within the allowable list to avoid unauthorized resource access
            const filePath = validateAndSanitizeFilePath(path.join(sanitizedDirPath, file));

            // Ensure that we are only deleting files, not directories
            const stat = fs.statSync(filePath);
            if (stat.isFile()) {
                fs.unlinkSync(filePath);
            } else fs.rmSync(filePath, { recursive: true, force: true });
        }

    } catch (error) {
        console.error(`Error cleaning directory '${sanitizedDirPath}':`, error);
        throw error;
    }
}

/**
 * Writes a .properties file containing environment variables.
 * @param {string} filePath - The path where the .properties file is to be written.
 * @param {Array<Object>} envVars - An array of objects representing environment variables, 
 * where each object contains a 'key' and 'value' property.
 */
function writeEnvFile(filePath, envVars) {
    const sanitizedFilePath = validateAndSanitizeFilePath(filePath);
    const fileContent = envVars.map(({key, value}) => `${key}=${value}`).join('\n');
    fs.writeFileSync(sanitizedFilePath, fileContent);
}

/**
 * Writes user stories documentation to a PDF file.
 * 
 * @param {string} dirPath - Directory path where the PDF will be saved.
 * @param {string} fileName - Name of the PDF file.
 * @param {Object} data - User stories data object containing:
 *   - projectName: Name of the project
 *   - projectVersion: Version of the project
 *   - projectType: Type of the project
 *   - dataFlows: Array of data flows with features and user stories
 * @returns {Promise<void>} - Resolves when PDF is written successfully.
 */
async function writeUserStoriesDocumentation(dirPath, fileName, data) {
    return new Promise((resolve, reject) => {
        try {
            ensureDirectoryExistsSync(dirPath);
            const filePath = path.join(dirPath, fileName);

            // Create a new PDF document
            const doc = new PDFDocument({
                layout: 'landscape',
                margins: {
                    top: 40,
                    bottom: 40,
                    left: 40,
                    right: 40
                },
                autoFirstPage: true,
                size: 'A4'
            });

            // Set document metadata
            doc.info.Title = `${data.projectName} - Requirements`;
            doc.info.Author = 'KPMG';
            doc.info.Subject = `Acceptance Criteria for ${data.projectName} (v${data.projectVersion})`;

            // Pipe the PDF to a file
            const stream = fs.createWriteStream(filePath);
            stream.on('finish', resolve);
            stream.on('error', reject);
            doc.pipe(stream);

            // Define color palette
            const colors = {
                navy: '#000080',
                lightBlue: '#F5F8FA',
                black: '#000000',
                white: '#FFFFFF',
                darkGray: '#333333'
            };

            // Get page dimensions
            const pageWidth = doc.page.width;
            const pageHeight = doc.page.height;
            const margins = doc.page.margins;
            const contentWidth = pageWidth - margins.left - margins.right;
            const footerReservedSpace = 50; // Reserve space at the bottom for footer

            // Add copyright footer function
            const addFooter = () => {
                const currentYear = new Date().getFullYear();
                const footerText = `© ${currentYear} KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.`;
                
                const footerY = pageHeight - margins.bottom + 10; // Position footer in the margin area
                doc.fontSize(6)
                    .fillColor(colors.black)
                    .text(footerText, margins.left, footerY, {
                        width: contentWidth,
                        align: 'center'
                    });
            };

            // --- HEADER SECTION ---
            doc.fontSize(16)
                .fillColor(colors.navy)
                .text(`${data.projectName} - Requirements`, { align: 'center' });

            doc.moveDown(0.3);
            doc.fontSize(10)
                .fillColor(colors.black)
                .text(`Version: ${data.projectVersion} | Project Type: ${data.projectType}`, { align: 'center' });

            doc.moveDown(0.3);
            doc.fontSize(8)
                .fillColor(colors.black)
                .text(`Generated: ${moment().format('MMMM D, YYYY [at] h:mm A')}`, { align: 'center' });

            doc.moveDown(1.5);

            // --- DATA FLOWS, FEATURES & USER STORIES ---
            const dataFlows = data.dataFlows || [];
            
            if (dataFlows.length === 0) {
                doc.fontSize(10)
                    .fillColor(colors.black)
                    .text('No requirements available for this project.', { align: 'center' });
            }

            for (let dfIndex = 0; dfIndex < dataFlows.length; dfIndex++) {
                const dataFlow = dataFlows[dfIndex];

                // Check for page break before starting a new data flow
                const dataFlowHeaderHeight = 80;
                if (doc.y + dataFlowHeaderHeight > pageHeight - margins.bottom - footerReservedSpace) {
                    doc.addPage();
                }

                // Data Flow header
                doc.fontSize(14)
                    .fillColor(colors.navy)
                    .text(`Data Flow: ${dataFlow.dataFlowName}`, { underline: true });
                
                doc.moveDown(1);

                const features = dataFlow.features || [];

                for (let i = 0; i < features.length; i++) {
                    const feature = features[i];

                    // Check for page break before starting a new feature
                    const featureHeaderHeight = 60;
                    if (doc.y + featureHeaderHeight > pageHeight - margins.bottom - footerReservedSpace) {
                        doc.addPage();
                    }

                    // Feature header
                    doc.fontSize(11)
                        .fillColor(colors.navy)
                        .text(`Feature: ${feature.featureName}`, { underline: false });
                    
                    doc.moveDown(0.3);

                    // Feature description
                    doc.fontSize(8)
                        .fillColor(colors.black)
                        .text(`${feature.featureDescription}`, {
                            align: 'justify',
                            width: contentWidth - 20,
                            indent: 10
                        });
                    
                    doc.moveDown(0.8);
                    
                    doc.moveDown(0.8);

                    // User Stories Table
                    if (feature.userStories && feature.userStories.length > 0) {
                        const userStories = feature.userStories;

                        // Table configuration
                        const tableTop = doc.y;
                        const columnWidths = [
                            contentWidth * 0.12,  // Story ID
                            contentWidth * 0.28,  // Story Details
                            contentWidth * 0.30,  // Acceptance Criteria
                            contentWidth * 0.30   // Test Cases
                        ];
                        const headers = ['Story ID', 'Story Details', 'Acceptance Criteria', 'Test Cases'];
                        const headerHeight = 20;

                        // Helper function to draw table header
                        const drawHeader = () => {
                            const headerY = doc.y;
                            
                            doc.rect(margins.left, headerY, contentWidth, headerHeight)
                               .fillAndStroke(colors.navy, colors.navy);
                            
                            doc.fontSize(8).fillColor(colors.white);
                            
                            let currentX = margins.left;
                            headers.forEach((header, index) => {
                                doc.text(header, currentX + 5, headerY + 6, {
                                    width: columnWidths[index] - 10,
                                    align: 'left'
                                });
                                currentX += columnWidths[index];
                            });
                            doc.y = headerY + headerHeight;
                        };

                        // Draw initial header
                        drawHeader();

                        // Draw data rows
                        for (let rowIndex = 0; rowIndex < userStories.length; rowIndex++) {
                            const story = userStories[rowIndex];
                            const rowData = [
                                story.storyId || '',
                                story.storyDetails || '',
                                story.acceptanceCriteria || '',
                                story.testCases || ''
                            ];

                            // Calculate row height based on the tallest cell
                            doc.fontSize(7);
                            let rowHeight = 0;
                            for (let colIndex = 0; colIndex < rowData.length; colIndex++) {
                                const cellHeight = doc.heightOfString(rowData[colIndex], {
                                    width: columnWidths[colIndex] - 10 // 5px padding on each side
                                });
                                rowHeight = Math.max(rowHeight, cellHeight);
                            }
                            rowHeight += 10; // Add padding

                            // Check if we need a new page
                            if (doc.y + rowHeight > pageHeight - margins.bottom - footerReservedSpace) {
                                doc.addPage();
                                drawHeader();
                            }

                            const rowY = doc.y;
                            
                            // Draw alternating row background
                            if (rowIndex % 2 === 1) { // Start with white, then light blue
                                doc.rect(margins.left, rowY, contentWidth, rowHeight).fill(colors.lightBlue);
                            }

                            // Draw cell borders and content
                            let currentX = margins.left;
                            doc.fillColor(colors.black);
                            for (let colIndex = 0; colIndex < rowData.length; colIndex++) {
                                const cellX = currentX + 5;
                                const cellY = rowY + 5;
                                const cellWidth = columnWidths[colIndex] - 10;
                                
                                doc.text(rowData[colIndex], cellX, cellY, {
                                    width: cellWidth,
                                    align: 'left'
                                });
                                doc.rect(currentX, rowY, columnWidths[colIndex], rowHeight).stroke();
                                currentX += columnWidths[colIndex];
                            }
                            
                            doc.y = rowY + rowHeight;
                        }
                        doc.moveDown(1.5);
                    } else {
                        doc.moveDown(1);
                    }
                }

                // Add space between data flows
                if (dfIndex < dataFlows.length - 1) {
                    doc.moveDown(2);
                }
            }

            // Add footer to the last page
            // Ensure we're not triggering a new page by checking if there's reasonable space
            // If current position is too far down, the footer will still render at the designated position
            const footerY = pageHeight - margins.bottom + 10;
            const currentYear = new Date().getFullYear();
            const footerText = `© ${currentYear} KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.`;
            
            doc.fontSize(6)
                .fillColor(colors.black)
                .text(footerText, margins.left, footerY, {
                    width: contentWidth,
                    align: 'center'
                });

            // Finalize the PDF
            doc.end();

        } catch (error) {
            console.error('Error writing user stories PDF:', error);
            reject(error);
        }
    });
}

module.exports = {
    ensureDirectoryExistsSync,
    readFileBuffer,
    readFileData,
    writeFileBuffer,
    writeFileData,
    writeFlowDocumentation,
    writeUserStoriesDocumentation,
    cleanUpFile,
    cleanUpDirectory,
    zipFileData,
    writeMarkDownFile,
    cleanUpFolders
};
