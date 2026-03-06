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
 * Uses managed identity for Azure, key-based auth for AWS/Local
 * @returns {Promise<Pool>}
 */
async function getVectorDBPool() {
    if (!vectorDBPool) {
        const poolConfig = await getPostgreSQLPoolConfig();
        vectorDBPool = new Pool(poolConfig);
        console.log('[DataStores] PostgreSQL pool initialized');
    }
    return vectorDBPool;
}

// Unified table name for all data stores
const DATA_STORE_TABLE_NAME = process.env.AI_DATA_STORE_TABLE || 'data_store';
const DOCUMENT_METADATA_TABLE = process.env.AI_DOCUMENT_METADATA_TABLE || 'document_metadata';

/**
 * Create or verify the unified data store table exists.
 * All data stores use the same table with document_id referencing document_metadata.
 * Authorization is now handled at application layer via MongoDB interface.
 * @param {string} storeName - Name of the data store (for logging)
 * @returns {Promise<string>} The table name 'data_store'
 * @throws {Error} If table creation fails
 */
async function createDataStoreTable(storeName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const vectorDim = process.env.AI_VECT_DB_LENGTH || 1024;
        
        // Create unified table if it doesn't exist (references document_metadata)
        const query = `
            CREATE TABLE IF NOT EXISTS ${DATA_STORE_TABLE_NAME} (
                id SERIAL PRIMARY KEY,
                document_id INTEGER NOT NULL REFERENCES ${DOCUMENT_METADATA_TABLE}(id) ON DELETE CASCADE,
                custom_attributes JSONB,
                file_metadata JSONB,
                embedding vector(${vectorDim}) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(document_id)
            )
        `;
        
        await client.query(query);
        
        // Note: RLS is not used. Authorization is handled at application layer via MongoDB.
        // All authenticated application users can query the table, but routes validate
        // access permissions using MongoDB_Interface_DataStores.hasProjectAccess()
        
        // Create indexes for performance
        await client.query(`CREATE INDEX IF NOT EXISTS idx_data_store_document ON ${DATA_STORE_TABLE_NAME}(document_id)`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_data_store_embedding ON ${DATA_STORE_TABLE_NAME} USING hnsw (embedding vector_cosine_ops)`);
        
        console.log(`Data store table verified: ${DATA_STORE_TABLE_NAME} for store: ${storeName} (dimensions: ${vectorDim})`);
        return DATA_STORE_TABLE_NAME;
        
    } catch (error) {
        console.error(`Data store table initialization error - store: ${storeName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Store file embedding in a data store table.
 * @param {number} documentId - Document ID from document_metadata table
 * @param {Object} customAttributes - Custom attributes as JSON object
 * @param {number[]} embedding - Embedding vector array
 * @param {Object} fileMetadata - File metadata including table analysis (optional)
 * @returns {Promise<number>} ID of the inserted/updated record
 * @throws {Error} If database operation fails
 */
async function storeDataStoreFileEmbedding(documentId, customAttributes, embedding, fileMetadata = null) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        
        const timestamp = new Date().toISOString();
        
        const query = `
            INSERT INTO ${DATA_STORE_TABLE_NAME} 
                (document_id, custom_attributes, file_metadata, embedding, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $5)
            ON CONFLICT (document_id) 
            DO UPDATE SET 
                custom_attributes = EXCLUDED.custom_attributes,
                file_metadata = EXCLUDED.file_metadata,
                embedding = EXCLUDED.embedding,
                updated_at = $5
            RETURNING id
        `;
        
        const values = [
            documentId,
            JSON.stringify(customAttributes || {}),
            fileMetadata ? JSON.stringify(fileMetadata) : null,
            JSON.stringify(embedding),
            timestamp
        ];
        
        const result = await client.query(query, values);
        console.log(`Data store file embedding stored - document_id: ${documentId}, id: ${result.rows[0].id}`);
        return result.rows[0].id;
        
    } catch (error) {
        console.error(`Data store file embedding error - document_id: ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Search for similar files within a specific data store using vector similarity.
 * @param {string} storeName - Name of the data store
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {number} limit - Maximum number of results to return
 * @param {number} threshold - Minimum similarity threshold (0-1)
 * @returns {Promise<Array>} Array of file records with similarity scores
 * @throws {Error} If search operation fails
 */
async function searchDataStoreFiles(storeName, queryEmbedding, limit = 5, threshold = 0.7) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        
        const query = `
            SELECT 
                d.id,
                m.store_name,
                m.file_name,
                m.file_path,
                m.file_type,
                m.description_text,
                d.custom_attributes,
                d.file_metadata,
                1 - (d.embedding <=> $1::vector) as similarity,
                d.created_at
            FROM ${DATA_STORE_TABLE_NAME} d
            JOIN ${DOCUMENT_METADATA_TABLE} m ON d.document_id = m.id
            WHERE m.store_name = $2 AND 1 - (d.embedding <=> $1::vector) >= $3
            ORDER BY d.embedding <=> $1::vector
            LIMIT $4
        `;
        
        const result = await client.query(query, [
            JSON.stringify(queryEmbedding),
            storeName,
            threshold,
            limit
        ]);
        
        console.log(`Data store search - store: ${storeName}, results: ${result.rows.length}`);
        return result.rows;
        
    } catch (error) {
        console.error(`Data store search error - store: ${storeName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Search across multiple data stores using vector similarity.
 * Results are combined and sorted by similarity score.
 * @param {Array<string>} storeNames - Array of data store names to search
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {number} limit - Maximum number of results to return
 * @param {number} threshold - Minimum similarity threshold (0-1)
 * @returns {Promise<Array>} Array of file records with similarity scores and store names
 * @throws {Error} If search operation fails
 */
async function searchAcrossDataStores(storeNames, queryEmbedding, limit = 5, threshold = 0.7) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        if (!storeNames || storeNames.length === 0) {
            return [];
        }
        
        // Note: Authorization is handled at application layer via MongoDB interface
        
        // Build IN clause for store names
        const storePlaceholders = storeNames.map((_, i) => `$${i + 2}`).join(', ');
        
        const query = `
            SELECT 
                m.store_name,
                d.id,
                m.file_name,
                m.file_path,
                m.file_type,
                m.description_text,
                d.custom_attributes,
                1 - (d.embedding <=> $1::vector) as similarity,
                d.created_at
            FROM ${DATA_STORE_TABLE_NAME} d
            JOIN ${DOCUMENT_METADATA_TABLE} m ON d.document_id = m.id
            WHERE m.store_name IN (${storePlaceholders}) AND 1 - (d.embedding <=> $1::vector) >= $${storeNames.length + 2}
            ORDER BY similarity DESC
            LIMIT $${storeNames.length + 3}
        `;
        
        const result = await client.query(query, [
            JSON.stringify(queryEmbedding),
            ...storeNames,
            threshold,
            limit
        ]);
        
        console.log(`Cross-store search - stores: ${storeNames.length}, results: ${result.rows.length}`);
        return result.rows;
        
    } catch (error) {
        console.error(`Cross-store search error - stores: ${storeNames.join(', ')}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Delete a file from a data store by document ID.
 * @param {number} documentId - Document ID from document_metadata table
 * @returns {Promise<number>} Number of records deleted
 * @throws {Error} If database operation fails
 */
async function deleteDataStoreFile(documentId) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        const query = `
            DELETE FROM ${DATA_STORE_TABLE_NAME}
            WHERE document_id = $1
        `;
        
        const result = await client.query(query, [documentId]);
        console.log(`Data store file deleted - document_id: ${documentId}, count: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Data store file delete error - document_id: ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Delete all files from a data store.
 * @param {string} storeName - Name of the data store
 * @returns {Promise<number>} Number of records deleted
 * @throws {Error} If delete operation fails
 */
async function dropDataStoreTable(storeName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        
        // Delete data_store records by JOINing with document_metadata
        const query = `
            DELETE FROM ${DATA_STORE_TABLE_NAME}
            WHERE document_id IN (
                SELECT id FROM ${DOCUMENT_METADATA_TABLE} WHERE store_name = $1
            )
        `;
        
        const result = await client.query(query, [storeName]);
        console.log(`Data store cleared: ${storeName}, files deleted: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Data store clear error - store: ${storeName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get all files from a data store.
 * @param {string} storeName - Name of the data store
 * @returns {Promise<Array>} Array of file records
 * @throws {Error} If query operation fails
 */
async function listDataStoreFiles(storeName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        
        const query = `
            SELECT 
                d.id,
                m.store_name,
                m.file_name,
                m.file_path,
                m.file_type,
                m.description_text,
                d.custom_attributes,
                d.created_at
            FROM ${DATA_STORE_TABLE_NAME} d
            JOIN ${DOCUMENT_METADATA_TABLE} m ON d.document_id = m.id
            WHERE m.store_name = $1
            ORDER BY d.created_at DESC
        `;
        
        const result = await client.query(query, [storeName]);
        console.log(`Data store files listed - store: ${storeName}, count: ${result.rows.length}`);
        return result.rows;
        
    } catch (error) {
        console.error(`Data store files list error - store: ${storeName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get metadata for a specific file in a data store.
 * @param {string} storeName - Name of the data store
 * @param {string} fileName - Name of the file
 * @returns {Promise<Object|null>} File metadata object or null if not found
 * @throws {Error} If query operation fails
 */
async function getFileMetadata(storeName, fileName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        
        const query = `
            SELECT
                m.file_name,
                m.file_path,
                m.file_type,
                m.description_text,
                d.custom_attributes,
                d.file_metadata
            FROM ${DOCUMENT_METADATA_TABLE} m
            LEFT JOIN ${DATA_STORE_TABLE_NAME} d ON d.document_id = m.id
            WHERE m.store_name = $1 AND m.file_name = $2
        `;
        
        const result = await client.query(query, [storeName, fileName]);
        
        if (result.rows.length === 0) {
            return null;
        }
        
        console.log(`File metadata retrieved - store: ${storeName}, file: ${fileName}`);
        return result.rows[0];
        
    } catch (error) {
        console.error(`Error getting file metadata - store: ${storeName}, file: ${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Update custom attributes for a specific file in a data store.
 * @param {number} documentId - Document ID from document_metadata table
 * @param {Object} customAttributes - New custom attributes object
 * @returns {Promise<number>} Number of rows updated
 * @throws {Error} If update operation fails
 */
async function updateDataStoreFileCustomAttributes(documentId, customAttributes) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Note: Authorization is handled at application layer via MongoDB interface
        const timestamp = new Date().toISOString();
        
        const query = `
            UPDATE ${DATA_STORE_TABLE_NAME}
            SET 
                custom_attributes = $1,
                updated_at = $2
            WHERE document_id = $3
        `;
        
        const result = await client.query(query, [
            JSON.stringify(customAttributes || {}),
            timestamp,
            documentId
        ]);
        
        console.log(`Updated custom attributes for document_id: ${documentId}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Error updating custom attributes for document_id: ${documentId}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

module.exports = {
    createDataStoreTable,
    storeDataStoreFileEmbedding,
    searchDataStoreFiles,
    searchAcrossDataStores,
    deleteDataStoreFile,
    dropDataStoreTable,
    listDataStoreFiles,
    getFileMetadata,
    updateDataStoreFileCustomAttributes
};
