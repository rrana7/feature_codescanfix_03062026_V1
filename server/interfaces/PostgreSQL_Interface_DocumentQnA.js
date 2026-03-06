// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { Pool } = require('pg');
const { getPostgreSQLPoolConfig } = require('../utilities/PostgreSQLConnector');

// Load environment variables
require('dotenv').config();

// PostgreSQL connection pool (lazy initialization)
let vectorDBPool = null;

/**
 * Get or create PostgreSQL connection pool
 * Azure: Uses managed identity, AWS/Local: Uses key-based auth
 * @returns {Promise<Pool>}
 */
async function getVectorDBPool() {
    if (!vectorDBPool) {
        const poolConfig = await getPostgreSQLPoolConfig();
        vectorDBPool = new Pool(poolConfig);
        console.log('[DocumentQnA] PostgreSQL pool initialized');
    }
    return vectorDBPool;
}

// Table name for document Q&A embeddings
const DOCUMENT_QNA_TABLE = process.env.AI_DOCUMENT_QNA_TABLE || 'document_qna_embeddings';
const DOCUMENT_METADATA_TABLE = process.env.AI_DOCUMENT_METADATA_TABLE || 'document_metadata';

/**
 * Create the document Q&A embeddings table if it doesn't exist.
 * Stores document chunks with vector embeddings for semantic search.
 * References document_metadata table for file information.
 * @returns {Promise<string>} The table name
 * @throws {Error} If table creation fails
 */
async function createDocumentQnATable() {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const vectorDim = process.env.AI_VECT_DB_LENGTH || 1024;
        
        // Enable pgvector extension
        await client.query('CREATE EXTENSION IF NOT EXISTS vector');
        
        // Create table for document chunks (references document_metadata)
        const query = `
            CREATE TABLE IF NOT EXISTS ${DOCUMENT_QNA_TABLE} (
                id SERIAL PRIMARY KEY,
                document_id INTEGER NOT NULL REFERENCES ${DOCUMENT_METADATA_TABLE}(id) ON DELETE CASCADE,
                chunk_index INTEGER NOT NULL,
                chunk_text TEXT NOT NULL,
                page_number INTEGER,
                embedding vector(${vectorDim}) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(document_id, chunk_index)
            )
        `;
        
        await client.query(query);
        
        // Create indexes for performance
        await client.query(`CREATE INDEX IF NOT EXISTS idx_doc_qna_document ON ${DOCUMENT_QNA_TABLE}(document_id)`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_doc_qna_embedding ON ${DOCUMENT_QNA_TABLE} USING hnsw (embedding vector_cosine_ops)`);
        
        console.log(`Document Q&A table created/verified: ${DOCUMENT_QNA_TABLE} (dimensions: ${vectorDim})`);
        return DOCUMENT_QNA_TABLE;
        
    } catch (error) {
        console.error(`Document Q&A table initialization error:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Store document chunks with embeddings in the database.
 * @param {number} documentId - Document ID from document_metadata table
 * @param {Array<Object>} chunks - Array of chunk objects with properties:
 *   - chunkIndex: number
 *   - chunkText: string
 *   - pageNumber: number (optional, for PDFs)
 *   - embedding: number[]
 * @returns {Promise<number>} Number of chunks inserted
 * @throws {Error} If database operation fails
 */
async function storeDocumentChunks(documentId, chunks) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        let insertedCount = 0;
        
        for (const chunk of chunks) {
            const query = `
                INSERT INTO ${DOCUMENT_QNA_TABLE} 
                    (document_id, chunk_index, chunk_text, page_number, embedding, created_at)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (document_id, chunk_index) 
                DO UPDATE SET 
                    chunk_text = EXCLUDED.chunk_text,
                    page_number = EXCLUDED.page_number,
                    embedding = EXCLUDED.embedding,
                    created_at = $6
            `;
            
            await client.query(query, [
                documentId,
                chunk.chunkIndex,
                chunk.chunkText,
                chunk.pageNumber || null,
                JSON.stringify(chunk.embedding),
                new Date().toISOString()
            ]);
            
            insertedCount++;
        }
        
        await client.query('COMMIT');
        
        console.log(`Stored ${insertedCount} chunks for document ID: ${documentId}`);
        return insertedCount;
        
    } catch (error) {
        await client.query('ROLLBACK');
        console.error(`Error storing document chunks for document ID ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Search for similar document chunks using vector similarity.
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {string} storeName - Optional store name to search within
 * @param {number} limit - Maximum number of results to return
 * @param {number} threshold - Minimum similarity threshold (0-1)
 * @returns {Promise<Array>} Array of chunk records with similarity scores and metadata
 * @throws {Error} If search operation fails
 */
async function searchDocumentChunks(queryEmbedding, storeName = null, limit = 5, threshold = 0.7) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        let query;
        let params;
        
        if (storeName) {
            // Search within specific store (JOIN with metadata)
            query = `
                SELECT
                    m.store_name,
                    m.file_name,
                    m.file_path,
                    m.file_type,
                    m.description_text,
                    q.chunk_index,
                    q.chunk_text,
                    q.page_number,
                    1 - (q.embedding <=> $1::vector) as similarity
                FROM ${DOCUMENT_QNA_TABLE} q
                JOIN ${DOCUMENT_METADATA_TABLE} m ON q.document_id = m.id
                WHERE m.store_name = $2
                    AND 1 - (q.embedding <=> $1::vector) >= $3
                ORDER BY similarity DESC
                LIMIT $4
            `;
            params = [JSON.stringify(queryEmbedding), storeName, threshold, limit];
        } else {
            // Search across all stores (JOIN with metadata)
            query = `
                SELECT 
                    m.store_name,
                    m.file_name,
                    m.file_path,
                    m.file_type,
                    m.description_text,
                    q.chunk_index,
                    q.chunk_text,
                    q.page_number,
                    1 - (q.embedding <=> $1::vector) as similarity
                FROM ${DOCUMENT_QNA_TABLE} q
                JOIN ${DOCUMENT_METADATA_TABLE} m ON q.document_id = m.id
                WHERE 1 - (q.embedding <=> $1::vector) >= $2
                ORDER BY similarity DESC
                LIMIT $3
            `;
            params = [JSON.stringify(queryEmbedding), threshold, limit];
        }
        
        const result = await client.query(query, params);
        
        console.log(`Found ${result.rows.length} similar chunks (threshold: ${threshold}, limit: ${limit})`);
        return result.rows;
        
    } catch (error) {
        console.error('Error searching document chunks:', error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Delete all chunks for a specific document by document ID.
 * @param {number} documentId - Document ID from document_metadata table
 * @returns {Promise<number>} Number of chunks deleted
 * @throws {Error} If delete operation fails
 */
async function deleteDocumentChunks(documentId) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            DELETE FROM ${DOCUMENT_QNA_TABLE}
            WHERE document_id = $1
        `;
        
        const result = await client.query(query, [documentId]);
        
        console.log(`Deleted ${result.rowCount} chunks for document ID: ${documentId}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Error deleting chunks for document ID ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get the total number of chunks for a document.
 * @param {number} documentId - Document identifier
 * @returns {Promise<number>} Number of chunks
 * @throws {Error} If query operation fails
 */
async function getDocumentChunkCount(documentId) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            SELECT COUNT(*) as count
            FROM ${DOCUMENT_QNA_TABLE}
            WHERE document_id = $1
        `;
        
        const result = await client.query(query, [documentId]);
        return parseInt(result.rows[0].count);
        
    } catch (error) {
        console.error(`Error getting chunk count for document ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get the chunk count and metadata for a specific file in a data store.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @returns {Promise<Object>} Object with count, file_type, file_path, and description_text
 * @throws {Error} If query operation fails
 */
async function getFileChunkCount(storeName, fileName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            SELECT 
                m.id as document_id,
                COUNT(q.*) as count,
                m.file_type,
                m.file_path,
                m.description_text
            FROM ${DOCUMENT_METADATA_TABLE} m
            LEFT JOIN ${DOCUMENT_QNA_TABLE} q ON q.document_id = m.id
            WHERE m.store_name = $1 AND m.file_name = $2
            GROUP BY m.id, m.file_type, m.file_path, m.description_text
        `;
        
        const result = await client.query(query, [storeName, fileName]);
        
        if (result.rows.length === 0) {
            return { count: 0, document_id: null, file_type: null, file_path: null, description_text: null };
        }
        
        return {
            count: parseInt(result.rows[0].count),
            document_id: result.rows[0].document_id,
            file_type: result.rows[0].file_type,
            file_path: result.rows[0].file_path,
            description_text: result.rows[0].description_text
        };
        
    } catch (error) {
        console.error(`Error getting chunk count for file ${storeName}/${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get all chunks for a specific document (for debugging/viewing).
 * @param {number} documentId - Document ID from document_metadata table
 * @returns {Promise<Array>} Array of chunk records
 * @throws {Error} If query operation fails
 */
async function listDocumentChunks(documentId) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            SELECT 
                id,
                document_id,
                chunk_index,
                chunk_text,
                page_number,
                created_at
            FROM ${DOCUMENT_QNA_TABLE}
            WHERE document_id = $1
            ORDER BY chunk_index ASC
        `;
        
        const result = await client.query(query, [documentId]);
        
        console.log(`Retrieved ${result.rows.length} chunks for document ID: ${documentId}`);
        return result.rows;
        
    } catch (error) {
        console.error(`Error listing chunks for document ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

module.exports = {
    createDocumentQnATable,
    storeDocumentChunks,
    searchDocumentChunks,
    deleteDocumentChunks,
    getDocumentChunkCount,
    getFileChunkCount,
    listDocumentChunks
};
