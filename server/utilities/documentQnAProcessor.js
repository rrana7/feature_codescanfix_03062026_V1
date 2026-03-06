// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

require('dotenv').config();

const fs = require('fs').promises;
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
const aiInterface = require('../interfaces/AI_Interface');
const fileParser = require('./fileParser');
const postgresInterface = require('../interfaces/PostgreSQL_Interface_DocumentQnA');

/**
 * Determine optimal chunk size based on file type.
 * Text documents use smaller chunks for precision.
 * Structured documents use larger chunks to preserve context (tables, data).
 * @param {string} fileType - File extension/type
 * @returns {number} Chunk size in characters
 */
function getChunkSizeForFileType(fileType) {
    const textTypes = ['pdf', 'docx', 'doc', 'txt'];
    const structuredTypes = ['csv', 'xlsx', 'xls', 'xlsm', 'json', 'xml', 'parquet'];
    
    if (textTypes.includes(fileType.toLowerCase())) {
        return parseInt(process.env.AI_DOCUMENT_QNA_CHUNK_SIZE_TEXT || '2000');
    } else if (structuredTypes.includes(fileType.toLowerCase())) {
        return parseInt(process.env.AI_DOCUMENT_QNA_CHUNK_SIZE_STRUCTURED || '4000');
    }
    
    // Default to text size for unknown types
    return parseInt(process.env.AI_DOCUMENT_QNA_CHUNK_SIZE_TEXT || '2000');
}

/**
 * Extract page numbers from PDF chunks if possible.
 * This is a basic heuristic - more sophisticated extraction would require
 * page-aware PDF parsing.
 * @param {string} chunkText - The chunk text
 * @param {number} chunkIndex - Index of the chunk
 * @param {number} totalChunks - Total number of chunks
 * @param {string} fileType - File type
 * @returns {number|null} Estimated page number or null
 */
function estimatePageNumber(chunkText, chunkIndex, totalChunks, fileType) {
    if (fileType.toLowerCase() !== 'pdf') {
        return null;
    }
    
    // Simple heuristic: assume even distribution of chunks across pages
    // This is approximate - proper implementation would use page-aware PDF parsing
    const avgChunksPerPage = 3; // Approximate: 3 chunks per page
    return Math.floor(chunkIndex / avgChunksPerPage) + 1;
}

/**
 * Split text into chunks using RecursiveCharacterTextSplitter.
 * @param {string} text - Text to split
 * @param {number} chunkSize - Size of each chunk
 * @param {number} chunkOverlap - Overlap between chunks
 * @returns {Promise<Array<string>>} Array of text chunks
 */
async function splitTextIntoChunks(text, chunkSize, chunkOverlap) {
    const splitter = new RecursiveCharacterTextSplitter({
        chunkSize: chunkSize,
        chunkOverlap: chunkOverlap,
        separators: ["\n\n", "\n", " ", ""]
    });
    
    const chunks = await splitter.splitText(text);
    return chunks;
}

/**
 * Process uploaded file for document Q&A.
 * Handles chunking and PostgreSQL embedding storage only.
 * Note: File upload, S3 storage, and MongoDB updates are handled by data-stores route.
 * @param {string} fileContentText - Pre-parsed file text content
 * @param {number} documentId - Document ID from document_metadata table
 * @param {Function} progressCallback - Optional callback for progress updates (stage, progress, message)
 * @returns {Promise<Object>} Object containing chunkCount
 * @throws {Error} If any step fails
 */
async function processDocumentForQnA(fileContentText, documentId, progressCallback = null) {
    console.log(`Processing document for Q&A: documentId ${documentId}`);
    
    const reportProgress = (progress, stage, message = '') => {
        if (progressCallback) {
            progressCallback(stage, progress, message);
        }
    };
    
    try {
        // Initialize PostgreSQL table if needed
        reportProgress(5, 'chunking', 'Initializing Q&A system...');
        await postgresInterface.createDocumentQnATable();
        
        // Validate pre-parsed content (handles both text strings and stringified structured data from CSV/JSON)
        if (!fileContentText) {
            throw new Error('Failed to extract text content from file');
        }
        
        // Content is already converted to string by dataStoreEmbedding (JSON.stringify for structured data)
        if (typeof fileContentText === 'string' && fileContentText.trim().length === 0) {
            throw new Error('File is empty or contains no meaningful content');
        }
        
        // Split text into chunks
        reportProgress(10, 'chunking', 'Splitting document into chunks...');
        const chunkSize = parseInt(process.env.AI_DOCUMENT_QNA_CHUNK_SIZE || '1000');
        const chunkOverlap = parseInt(process.env.AI_DOCUMENT_QNA_CHUNK_OVERLAP || '200');
        
        console.log(`Using chunk size: ${chunkSize}, overlap: ${chunkOverlap}`);
        
        const textChunks = await splitTextIntoChunks(fileContentText, chunkSize, chunkOverlap);
        
        console.log(`Created ${textChunks.length} chunks from document`);
        
        if (textChunks.length === 0) {
            throw new Error('No chunks created from document');
        }
        
        reportProgress(30, 'chunking', `Created ${textChunks.length} chunks`);
        
        // Generate embeddings
        reportProgress(35, 'embedding', `Generating embeddings for ${textChunks.length} chunks...`);
        const embeddingsModel = aiInterface.createEmbeddingsModel();
        console.log(`Generating embeddings for ${textChunks.length} chunks...`);
        const embeddings = await embeddingsModel.embedDocuments(textChunks);
        
        if (embeddings.length !== textChunks.length) {
            throw new Error(`Embedding count mismatch: expected ${textChunks.length}, got ${embeddings.length}`);
        }
        
        reportProgress(75, 'embedding', 'Embeddings generated successfully');
        
        // Prepare chunks for PostgreSQL storage
        reportProgress(80, 'storing', 'Preparing chunks for storage...');
        const chunksToStore = textChunks.map((chunkText, index) => ({
            chunkIndex: index,
            chunkText: chunkText,
            pageNumber: null,
            embedding: embeddings[index]
        }));
        
        // Store chunks in PostgreSQL document_qna_embeddings table
        reportProgress(85, 'storing', `Storing ${chunksToStore.length} chunks...`);
        await postgresInterface.storeDocumentChunks(documentId, chunksToStore);
        
        reportProgress(100, 'storing', 'Q&A chunks stored successfully');
        console.log(`Q&A processing complete: documentId ${documentId} (${textChunks.length} chunks)`);
        
        return {
            chunkCount: textChunks.length
        };
        
    } catch (error) {
        console.error('Error processing document for Q&A:', error.message);
        throw error;
    }
}

module.exports = {
    processDocumentForQnA,
    splitTextIntoChunks,
    getChunkSizeForFileType
};
