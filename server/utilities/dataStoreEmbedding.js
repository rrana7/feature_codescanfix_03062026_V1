// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

require('dotenv').config();

const fs = require('fs').promises;
const aiInterface = require('../interfaces/AI_Interface');
const fileParser = require('./fileParser');

/**
 * Generate a description for a file using LLM.
 * Analyzes file content and generates a concise business description.
 * @param {string} fileName - Name of the file
 * @param {string} fileType - File extension/type
 * @param {string} fileContent - Content of the file
 * @returns {Promise<string>} Generated description text
 * @throws {Error} If LLM invocation fails
 */
async function generateFileDescription(fileName, fileType, fileContent) {
    console.log(`    Generating description for file: ${fileName}`);
    
    // Create LLM instance with low temperature for consistency
    const llm = aiInterface.createLLMModel(0.0, 64000);
    
    const prompt = `Analyze the following file content and generate a concise business description (2-3 sentences) of what this file contains and its purpose.

File Name: ${fileName}
File Type: ${fileType}

File Content:
${fileContent}

IMPORTANT:
- Write ONLY the description in plain text
- Do NOT mention the file type or format
- Do NOT include any headers, labels, markdown, or formatting
- Focus on the business content and purpose
- This description will be used to create a vector embedding for semantic search

Description:`;
    
    try {
        const response = await llm.invoke(prompt);
        let description = response.content.trim();
        
        // Remove markdown formatting if present
        description = description.replace(/```\w*\s*/g, '').replace(/```\s*/g, '');
        description = description.replace(/^(Description:|File Description:)\s*/i, '');
        description = description.trim();
        
        console.log(`    ✓ Generated file description (${description.length} chars)`);
        return description;
        
    } catch (error) {
        console.error(`    ✗ Error generating file description:`, error.message);
        throw error;
    }
}

/**
 * Generate custom attribute values using LLM.
 * Analyzes file content and assigns appropriate values based on the schema.
 * @param {string} fileName - Name of the file
 * @param {string} fileContent - Content of the file
 * @param {string} description - Generated description of the file
 * @param {Array} customAttributesSchema - Schema defining custom attributes
 * @returns {Promise<Object>} Object with attribute name-value pairs
 */
async function generateCustomAttributeValues(fileName, fileContent, description, customAttributesSchema) {
    console.log(`    Generating custom attribute values for ${customAttributesSchema.length} attributes`);
    
    try {
        // Create LLM instance with moderate temperature for variety
        const llm = aiInterface.createLLMModel(0.0, 10000);
        
        // Build schema description for prompt with clear structure
        const schemaDescription = customAttributesSchema.map((attr, idx) => {
            let attrDesc = `Attribute ${idx + 1}:
  - Name: "${attr.name}"
  - Data Type: ${attr.dataType}
  - Description: ${attr.description}`;
            if (attr.allowableValues && attr.allowableValues.length > 0) {
                attrDesc += `\n  - Allowed Values: ${attr.allowableValues.join(', ')}`;
            }
            return attrDesc;
        }).join('\n\n');
        
        const prompt = `Analyze the following file and assign appropriate values to the custom attributes based on the file content and description.

File Name: ${fileName}
Description: ${description}

File Content:
${fileContent}

Custom Attributes Schema:
${schemaDescription}

IMPORTANT INSTRUCTIONS:
1. Assign a value to EACH attribute based on the file content
2. If allowable values are specified, you MUST choose from that list ONLY
3. Match the data type specified
4. Use the exact attribute Name as the JSON key (the value in quotes after "Name:")
5. Return ONLY a JSON object with NO explanation or markdown formatting

Example response format (use the actual attribute names from the schema):
{
  "attribute1": "value1",
  "attribute2": 123,
  "attribute3": true
}

Response:`;
        
        const response = await llm.invoke(prompt);
        let jsonText = response.content.trim();
        
        // Remove markdown code blocks if present
        jsonText = jsonText.replace(/```json\s*/g, '').replace(/```\s*/g, '');
        
        // Parse JSON response
        const attributeValues = JSON.parse(jsonText);
        
        // Validate and convert values
        const validatedAttributes = {};
        
        for (const attr of customAttributesSchema) {
            const value = attributeValues[attr.name];
            
            // Check if value exists
            if (value === undefined || value === null) {
                console.warn(`    ⚠ No value provided for attribute: ${attr.name}`);
                continue;
            }
            
            // Validate against allowable values
            if (attr.allowableValues && attr.allowableValues.length > 0) {
                const stringValue = String(value);
                if (!attr.allowableValues.includes(stringValue)) {
                    console.warn(`    ⚠ Invalid value "${stringValue}" for ${attr.name}, using first allowable value`);
                    validatedAttributes[attr.name] = attr.allowableValues[0];
                    continue;
                }
            }
            
            // Type conversion based on data type
            switch (attr.dataType.toUpperCase()) {
                case 'INTEGER':
                case 'BIGINT':
                    validatedAttributes[attr.name] = parseInt(value);
                    break;
                case 'NUMERIC':
                case 'DECIMAL':
                case 'REAL':
                case 'DOUBLE PRECISION':
                    validatedAttributes[attr.name] = parseFloat(value);
                    break;
                case 'BOOLEAN':
                    validatedAttributes[attr.name] = Boolean(value);
                    break;
                case 'TEXT':
                default:
                    validatedAttributes[attr.name] = String(value);
                    break;
            }
        }
        
        console.log(`    ✓ Generated custom attribute values:`, validatedAttributes);
        return validatedAttributes;
        
    } catch (error) {
        console.error(`    ✗ Error generating custom attribute values:`, error.message);
        return {}; // Return empty object on error
    }
}

/**
 * Create embedding vector for text.
 * Uses the configured embeddings model to generate a vector representation.
 * Truncates text if needed based on model limits.
 * @param {string} text - Text to embed
 * @param {string} modelName - Embedding model name for truncation limits
 * @returns {Promise<number[]>} Embedding vector array
 * @throws {Error} If embedding generation fails
 */
async function createEmbedding(text, modelName) {

    // Model-specific character limits (conservative estimates)
    const MODEL_LIMITS = {
        'cohere': 1800,  // ~512 tokens
        'titan': 30000,  // ~8192 tokens
        'embeddinggemma': 8000, // ~2048 tokens
        'nomic-embed-text': 8000 // ~2048 tokens
    };
    
    // Determine max length based on model
    let maxLength = 30000; // Default to large
    for (const [key, limit] of Object.entries(MODEL_LIMITS)) {
        if (modelName.toLowerCase().includes(key)) {
            maxLength = limit;
            break;
        }
    }
    
    // Truncate if needed
    const truncatedText = text.length > maxLength 
        ? text.substring(0, maxLength) + '...' 
        : text;
    
    if (text.length > maxLength) {
        console.log(`    ⚠ Truncated description from ${text.length} to ${truncatedText.length} chars`);
    }
    
    console.log(`    Creating embedding for text (${truncatedText.length} chars)`);
    
    // Create embeddings model instance
    const embeddingsModel = aiInterface.createEmbeddingsModel();
    
    try {
        const embeddings = await embeddingsModel.embedDocuments([truncatedText]);
        const embedding = embeddings[0];
        console.log(`    ✓ Created embedding (dimension: ${embedding.length})`);
        return embedding;

    } catch (error) {
        console.error(`    ✗ Error creating embedding:`, error.message);
        throw error;
    }
}

/**
 * Generate file metadata recommendations using LLM.
 * Analyzes document structure and provides guidance for input-file node creation.
 * @param {string} fileName - Name of the file
 * @param {string} fileType - File type
 * @param {Object} structuralMetadata - Metadata from extractDocumentMetadata
 * @returns {Promise<Object>} Recommended settings and analysis
 */
async function generateFileMetadataAnalysis(fileName, fileType, structuralMetadata) {
    console.log(`    Analyzing file metadata: ${fileName}`);
    
    // Only analyze Word/PDF files with tables
    if (!structuralMetadata || !['docx', 'pdf'].includes(fileType) || structuralMetadata.tableCount === 0) {
        return null;
    }
    
    const llm = aiInterface.createLLMModel(0.0, 10000);
    
    const prompt = `Analyze this document structure and provide recommendations for data extraction:

File Name: ${fileName}
File Type: ${fileType}
Table Count: ${structuralMetadata.tableCount}

Table Details:
${structuralMetadata.tables.map(t => `
Table ${t.tableIndex}:
- Row Count: ${t.rowCount}
- Column Count: ${t.columnCount}
- First Row: ${JSON.stringify(t.firstRow)}
- Last Row: ${JSON.stringify(t.lastRow)}
`).join('\n')}

ANALYZE:
1. Which table index is most likely the main data table (not headers/metadata)?
2. Does the first row appear to be column headers?
3. Does the last row appear to be a footer/total row? Look for:
   - Values like "Total", "Totals", "Sum", "Grand Total", "Summary", "Subtotal"
   - Aggregated numbers that don't match data semantics
   - Empty cells combined with aggregate values
4. How many data rows (excluding headers and footers)?

CRITICAL RULES:
- If you detect ANY footer/total row, you MUST set hasFooterRows=true and provide recommendedFileRowLimit
- Footer rows corrupt data analysis (averages, sums, counts) and MUST be excluded
- Table size is IRRELEVANT - even small tables need footer rows excluded
- If last row contains "Total", "Totals", "Sum", etc. → ALWAYS exclude it
- recommendedFileRowLimit calculation:
  * Count ONLY the data rows (exclude header row if present, exclude footer rows)
  * Example: 1 header + 5 data rows + 1 footer = recommendedFileRowLimit should be 5
  * Example: 10 data rows + 1 footer (no header) = recommendedFileRowLimit should be 10
- If NO footer rows detected, set hasFooterRows=false and recommendedFileRowLimit=null

RESPOND with ONLY a JSON object (no markdown):
{
  "recommendedTableIndex": number,
  "hasHeaders": boolean,
  "hasFooterRows": boolean,
  "footerRowCount": number,
  "recommendedFileRowLimit": number or null,
  "reasoning": "brief explanation"
}

Response:`;
    
    try {
        const response = await llm.invoke(prompt);
        let jsonText = response.content.trim();
        jsonText = jsonText.replace(/```json\s*/g, '').replace(/```\s*/g, '');
        
        const analysis = JSON.parse(jsonText);
        console.log(`    ✓ File metadata analysis completed`);
        return analysis;
        
    } catch (error) {
        console.error(`    ✗ Error analyzing file metadata:`, error.message);
        return null;
    }
}

/**
 * Parse file content based on file type.
 * Extracts text content from various file formats.
 * @param {string} tempFilePath - Path to temporary file
 * @param {string} fileType - File extension/type
 * @param {Buffer} fileBuffer - Optional pre-read file buffer to avoid duplicate reads
 * @returns {Promise<string>} Extracted text content
 * @throws {Error} If file reading fails
 */
async function parseFileContent(tempFilePath, fileType, fileBuffer = null) {
    let fileContentText;
    try {
        // Use provided buffer or read from file
        if (!fileBuffer) {
            fileBuffer = await fs.readFile(tempFilePath);
        }
        
        // Use fileParser to extract content based on file type
        const parsedContent = await fileParser.parseFileData(
            fileBuffer,
            fileType,
            ',',
            true,
            null,
            0,
            true // extractFullText = true for document types
        );
        
        // Convert parsed content to string for embeddings/AI processing
        if (typeof parsedContent === 'string') {
            fileContentText = parsedContent;
        } else if (Array.isArray(parsedContent) || typeof parsedContent === 'object') {
            fileContentText = JSON.stringify(parsedContent, null, 2);
        } else {
            fileContentText = String(parsedContent);
        }
    } catch (parseError) {
        console.warn(`Failed to parse file with fileParser, falling back to UTF-8 read: ${parseError.message}`);
        // Fallback to simple UTF-8 read for unsupported types
        fileContentText = await fs.readFile(tempFilePath, 'utf-8');
    }
    
    // Validate file content - handle both text and structured data
    if (!fileContentText) {
        throw new Error('Could not extract content from file');
    }
    
    // Check if content is meaningful (not just empty string after conversion)
    if (typeof fileContentText === 'string' && fileContentText.trim().length === 0) {
        throw new Error('File is empty or contains no meaningful content');
    }
    
    return fileContentText;
}

/**
 * Process uploaded file for data store.
 * Complete pipeline: parse content, generate description, generate attributes, create embedding.
 * @param {string} tempFilePath - Path to temporary uploaded file
 * @param {string} fileName - Original file name
 * @param {string} fileType - File extension/type
 * @param {Array} customAttributesSchema - Schema for custom attributes
 * @returns {Promise<Object>} Object containing description, customAttributes, embedding, and fileContentText
 * @throws {Error} If any step fails
 */
async function processFileForDataStore(tempFilePath, fileName, fileType, customAttributesSchema, progressCallback = null) {
    const modelName = process.env.AI_EMBED_MODEL_NAME;
    
    console.log(`Processing file for data store: ${fileName}`);
    
    // Stage 1: Parsing (0-20%)
    if (progressCallback) progressCallback('parsing', 10);
    
    // Read file buffer once for Word/PDF files to avoid duplicate reads
    let fileBuffer = null;
    if (['docx', 'pdf'].includes(fileType)) {
        fileBuffer = await fs.readFile(tempFilePath);
    }
    
    // Parse file content (reusing buffer for Word/PDF)
    const fileContentText = await parseFileContent(tempFilePath, fileType, fileBuffer);
    
    if (progressCallback) progressCallback('parsing', 20);
    
    // Extract structural metadata for Word/PDF
    let structuralMetadata = null;
    let fileMetadata = null;
    
    if (['docx', 'pdf'].includes(fileType)) {
        structuralMetadata = await fileParser.extractDocumentMetadata(fileBuffer, fileType);
        
        // Analyze metadata with LLM
        fileMetadata = await generateFileMetadataAnalysis(fileName, fileType, structuralMetadata);
    }
    
    // Stage 2: Generating description (20-40%)
    if (progressCallback) progressCallback('analyzing', 25);
    const description = await generateFileDescription(fileName, fileType, fileContentText);
    console.log(`Generated description: ${description}`);
    
    if (progressCallback) progressCallback('analyzing', 40);
    
    // Generate custom attribute values using LLM if schema is defined
    let customAttributes = {};
    if (customAttributesSchema && customAttributesSchema.length > 0) {
        if (progressCallback) progressCallback('analyzing', 45);
        customAttributes = await generateCustomAttributeValues(
            fileName,
            fileContentText,
            description,
            customAttributesSchema
        );
        if (progressCallback) progressCallback('analyzing', 55);
    }
    
    // Stage 3: Creating embeddings (55-70%)
    if (progressCallback) progressCallback('vectorizing', 60);
    console.log(`Creating embedding for file: ${fileName}`);
    const embedding = await createEmbedding(description, modelName);
    if (progressCallback) progressCallback('vectorizing', 70);
    
    return {
        description,
        customAttributes,
        embedding,
        fileContentText,
        fileMetadata
    };
}

module.exports = {
    generateFileDescription,
    generateCustomAttributeValues,
    createEmbedding,
    parseFileContent,
    processFileForDataStore
};
