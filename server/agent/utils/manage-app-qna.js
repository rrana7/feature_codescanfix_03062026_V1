// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Utility script to load App QnA content from JSON files
 * 
 * Usage:
 *   node server/agent/utils/manage-app-qna.js <pdf_file_path> [table_name]
 * 
 * Examples:
 *   node server/agent/utils/manage-app-qna.js "KLC 2.0 Training.pdf"
 *   node server/agent/utils/manage-app-qna.js "KLC 2.0 Training.pdf" custom_table_name
 */

// Load environment variables
require('dotenv').config();

// Import modules
const fs = require('fs');
const path = require('path');
const postgresInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');
const aiInterface = require('../../interfaces/AI_Interface');
// Fix pdf-parse FontLoader crash on Node.js v25+ (disables font face loading + canvas mock fallback)
const { setupPdfJsCompat } = require('../../utilities/pdfCanvasMock');
setupPdfJsCompat();

const pdfParse = require('pdf-parse');
const AI_FAQ_EMBED_TABLE = process.env.AI_FAQ_EMBED_TABLE || 'faq_embeddings';


/**
 * Load content from PDF file into specified table
 */
async function loadFromPDF(pdfFilePath, tableName = null) {
    console.log(`\n📁 Loading content from PDF file: ${pdfFilePath}`);
    
    if (!fs.existsSync(pdfFilePath)) {
        throw new Error(`PDF file not found: ${pdfFilePath}`);
    }
    
    // Determine table name
    if (!tableName) {
        tableName = AI_FAQ_EMBED_TABLE;
    }
    
    console.log(`📊 Target table: ${tableName}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await postgresInterface.initializeVectorDB();
        
        // Ensure table exists and load content from PDF
        await ensureTableAndContentFromPDF(vectorDBClient, pdfFilePath, tableName);
        
        console.log(`✅ Content loaded successfully into table: ${tableName}`);
        
    } finally {
        if (vectorDBClient) {
            await postgresInterface.closeConnection(vectorDBClient);
        }
    }
}

// ============================================================================
// Helper Functions (moved from search-app-qna.js for direct usage)
// ============================================================================

/**
 * Ensure table exists and content is loaded from PDF file
 * @param {Object} vectorDBClient - PostgreSQL client
 * @param {string} pdfFilePath - Path to PDF file
 * @param {string} tableName - Table name to create
 */
async function ensureTableAndContentFromPDF(vectorDBClient, pdfFilePath, tableName) {
    try {
        console.log(`📋 Ensuring table "${tableName}" exists and is populated...`);

        // Drop existing table if it exists
        await dropTableIfExists(vectorDBClient, tableName);

        // Create table
        await createAppQnATable(vectorDBClient, tableName);

        // Load and process PDF file
        if (!fs.existsSync(pdfFilePath)) {
            throw new Error(`PDF file not found: ${pdfFilePath}`);
        }

        console.log(`📄 Loading PDF document: ${pdfFilePath}`);
        
        // Load PDF using pdf-parse
        const pdfBuffer = fs.readFileSync(pdfFilePath);
        const pdfData = await pdfParse(pdfBuffer);
        
        console.log(`📑 PDF loaded with ${pdfData.numpages} page(s)`);

        // Create document structure similar to LangChain format
        const docs = [{
            pageContent: pdfData.text,
            metadata: {
                source: pdfFilePath,
                totalPages: pdfData.numpages
            }
        }];

        // Simple text chunking without external dependencies
        const chunkSize = parseInt(process.env.AI_PDF_CHUNK_SIZE || '1000');
        const chunkOverlap = parseInt(process.env.AI_PDF_CHUNK_OVERLAP || '200');

        console.log(`🔧 Splitting text into chunks (size: ${chunkSize}, overlap: ${chunkOverlap})`);
        
        // Split all documents into chunks
        const chunks = [];
        for (let i = 0; i < docs.length; i++) {
            const doc = docs[i];
            const docChunks = splitTextIntoChunks(doc.pageContent, chunkSize, chunkOverlap);
            
            // Add metadata and create structured chunks
            for (let j = 0; j < docChunks.length; j++) {
                const chunk = docChunks[j];
                if (chunk.trim().length > 50) { // Skip very short chunks
                    chunks.push({
                        content: chunk.trim(),
                        metadata: {
                            source: pdfFilePath,
                            totalPages: doc.metadata.totalPages,
                            chunkIndex: j
                        }
                    });
                }
            }
        }

        console.log(`📝 Created ${chunks.length} text chunks from PDF`);

        // Always populate table with fresh content
        console.log(`🔄 Populating table with content from PDF file...`);
        await populateTableFromPDFChunks(vectorDBClient, tableName, chunks);
        console.log(`✅ Table populated successfully`);
        
        // Get final count
        const finalCount = await getTableRowCount(vectorDBClient, tableName);
        console.log(`📊 Table "${tableName}" now contains ${finalCount} records`);

    } catch (error) {
        console.error(`❌ Error ensuring table and content:`, error);
        throw error;
    }
}

/**
 * Simple text splitter function to replace RecursiveCharacterTextSplitter
 * @param {string} text - Text to split
 * @param {number} chunkSize - Size of each chunk
 * @param {number} chunkOverlap - Overlap between chunks
 * @returns {Array} Array of text chunks
 */
function splitTextIntoChunks(text, chunkSize, chunkOverlap) {
    const chunks = [];
    const separators = ['\n\n', '\n', '.', ' '];
    
    // Try to split by separators in order of preference
    let sentences = [text];
    for (const separator of separators) {
        const newSentences = [];
        for (const sentence of sentences) {
            if (sentence.length <= chunkSize) {
                newSentences.push(sentence);
            } else {
                newSentences.push(...sentence.split(separator));
            }
        }
        sentences = newSentences;
        // If all sentences are small enough, break
        if (sentences.every(s => s.length <= chunkSize)) {
            break;
        }
    }
    
    // Build chunks with overlap
    let currentChunk = '';
    for (const sentence of sentences) {
        if (currentChunk.length + sentence.length <= chunkSize) {
            currentChunk += (currentChunk ? ' ' : '') + sentence;
        } else {
            if (currentChunk) {
                chunks.push(currentChunk.trim());
                // Add overlap
                const words = currentChunk.split(' ');
                const overlapWords = Math.floor(chunkOverlap / 5); // Rough estimate
                currentChunk = words.slice(-overlapWords).join(' ');
            }
            currentChunk += (currentChunk ? ' ' : '') + sentence;
        }
    }
    
    if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
    }
    
    return chunks.filter(chunk => chunk.length > 0);
}

/**
 * Drop table if it exists
 * @param {Object} client - PostgreSQL client
 * @param {string} tableName - Table name to drop
 */
async function dropTableIfExists(client, tableName) {
    try {
        await client.query(`DROP TABLE IF EXISTS ${tableName} CASCADE`);
        console.log(`🗑️  Dropped existing table "${tableName}"`);
    } catch (error) {
        console.error(`❌ Error dropping table "${tableName}":`, error);
        throw error;
    }
}

/**
 * Create app QnA table if it doesn't exist
 * @param {Object} client - PostgreSQL client
 * @param {string} tableName - Table name
 */
async function createAppQnATable(client, tableName) {
    const vectorDim = process.env.AI_VECT_DB_LENGTH || 1024;

    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS ${tableName} (
            id SERIAL PRIMARY KEY,
            content TEXT NOT NULL,
            metadata JSONB,
            embedding vector(${vectorDim}) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `;

    await client.query(createTableQuery);
    console.log(`🗄️  Table "${tableName}" created/verified (dimensions: ${vectorDim})`);

    // Create index for faster similarity searches
    const indexQuery = `CREATE INDEX IF NOT EXISTS ${tableName}_embedding_idx ON ${tableName} USING ivfflat (embedding vector_cosine_ops)`;
    await client.query(indexQuery);
    console.log(`🔍 Index created/verified for table "${tableName}"`);
}

/**
 * Get row count for a table
 * @param {Object} client - PostgreSQL client
 * @param {string} tableName - Table name
 * @returns {Promise<number>} Row count
 */
async function getTableRowCount(client, tableName) {
    const result = await client.query(`SELECT COUNT(*) FROM ${tableName}`);
    return parseInt(result.rows[0].count);
}

/**
 * Populate table from PDF chunks
 * @param {Object} client - PostgreSQL client
 * @param {string} tableName - Table name
 * @param {Array} chunks - Array of text chunks from PDF
 */
async function populateTableFromPDFChunks(client, tableName, chunks) {
    const embeddingsModel = aiInterface.createEmbeddingsModel();

    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        
        try {
            // Create embedding from content
            console.log(`🧠 Creating embedding for chunk ${i + 1}/${chunks.length} (page ${chunk.metadata.page})`);
            const embedding = await embeddingsModel.embedQuery(chunk.content);

            // Insert into table
            const insertQuery = `
                INSERT INTO ${tableName} (content, metadata, embedding)
                VALUES ($1, $2, $3)
            `;

            const values = [
                chunk.content,
                chunk.metadata || {},
                JSON.stringify(embedding)
            ];

            await client.query(insertQuery, values);
            console.log(`💾 Stored embedding for chunk ${i + 1}/${chunks.length}`);

        } catch (error) {
            console.error(`❌ Error processing chunk ${i + 1}:`, error);
            // Continue with next chunk
        }
    }
}

/**
 * Main function
 */
async function main() {
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.log(`
Usage: node server/agent/utils/manage-app-qna.js <pdf_file_path> [table_name]

Load training content from PDF file into vector database table.

Arguments:
  pdf_file_path   Path to PDF file containing training documentation
  table_name      Optional custom table name (default: faq_embeddings)

Environment Variables:
  AI_PDF_CHUNK_SIZE     Text chunk size for splitting (default: 1000)
  AI_PDF_CHUNK_OVERLAP  Overlap between chunks (default: 200)

Examples:
  node server/agent/utils/manage-app-qna.js "KLC 2.0 Training.pdf"
  node server/agent/utils/manage-app-qna.js "KLC 2.0 Training.pdf" klc_training_data
        `);
        process.exit(1);
    }
    
    try {
        const pdfFilePath = args[0];
        const tableName = args[1] || null;
        
        await loadFromPDF(pdfFilePath, tableName);
        console.log('\n✅ PDF content loaded successfully');
        
    } catch (error) {
        console.error(`\n❌ Failed to load PDF content: ${error.message}`);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}