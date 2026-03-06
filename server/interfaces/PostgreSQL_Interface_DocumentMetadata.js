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
        console.log('[DocumentMetadata] PostgreSQL pool initialized');
    }
    return vectorDBPool;
}

// Table name for document metadata
const DOCUMENT_METADATA_TABLE = process.env.AI_DOCUMENT_METADATA_TABLE || 'document_metadata';

/**
 * Create the document metadata table if it doesn't exist.
 * This table serves as the single source of truth for document metadata,
 * shared across both Q&A and Search systems.
 * @returns {Promise<string>} The table name
 * @throws {Error} If table creation fails
 */
async function createDocumentMetadataTable() {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        // Create table for document metadata
        const query = `
            CREATE TABLE IF NOT EXISTS ${DOCUMENT_METADATA_TABLE} (
                id SERIAL PRIMARY KEY,
                store_name TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_type TEXT,
                description_text TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(store_name, file_name)
            )
        `;
        
        await client.query(query);
        
        // Create indexes for performance
        await client.query(`CREATE INDEX IF NOT EXISTS idx_metadata_store_file ON ${DOCUMENT_METADATA_TABLE}(store_name, file_name)`);
        await client.query(`CREATE INDEX IF NOT EXISTS idx_metadata_store ON ${DOCUMENT_METADATA_TABLE}(store_name)`);
        
        console.log(`Document metadata table created/verified: ${DOCUMENT_METADATA_TABLE}`);
        return DOCUMENT_METADATA_TABLE;
        
    } catch (error) {
        console.error(`Document metadata table initialization error:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Store or update document metadata.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @param {string} filePath - S3 file path/URI
 * @param {string} fileType - File type/extension
 * @param {string} description - Description text of the file
 * @returns {Promise<number>} Document ID
 * @throws {Error} If database operation fails
 */
async function storeDocumentMetadata(storeName, fileName, filePath, fileType, description) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const timestamp = new Date().toISOString();
        
        const query = `
            INSERT INTO ${DOCUMENT_METADATA_TABLE} 
                (store_name, file_name, file_path, file_type, description_text, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $6)
            ON CONFLICT (store_name, file_name) 
            DO UPDATE SET 
                file_path = EXCLUDED.file_path,
                file_type = EXCLUDED.file_type,
                description_text = EXCLUDED.description_text,
                updated_at = $6
            RETURNING id
        `;
        
        const result = await client.query(query, [
            storeName,
            fileName,
            filePath,
            fileType,
            description || '',
            timestamp
        ]);
        
        const documentId = result.rows[0].id;
        console.log(`Document metadata stored - store: ${storeName}, file: ${fileName}, id: ${documentId}`);
        return documentId;
        
    } catch (error) {
        console.error(`Error storing document metadata for ${storeName}/${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get document metadata by store name and file name.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @returns {Promise<Object|null>} Metadata object or null if not found
 * @throws {Error} If query operation fails
 */
async function getDocumentMetadata(storeName, fileName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            SELECT id, store_name, file_name, file_path, file_type, description_text, created_at, updated_at
            FROM ${DOCUMENT_METADATA_TABLE}
            WHERE store_name = $1 AND file_name = $2
        `;
        
        const result = await client.query(query, [storeName, fileName]);
        
        if (result.rows.length === 0) {
            return null;
        }
        
        return result.rows[0];
        
    } catch (error) {
        console.error(`Error getting metadata for ${storeName}/${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Get document ID by store name and file name.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @returns {Promise<number|null>} Document ID or null if not found
 * @throws {Error} If query operation fails
 */
async function getDocumentId(storeName, fileName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            SELECT id
            FROM ${DOCUMENT_METADATA_TABLE}
            WHERE store_name = $1 AND file_name = $2
        `;
        
        const result = await client.query(query, [storeName, fileName]);
        
        if (result.rows.length === 0) {
            return null;
        }
        
        return result.rows[0].id;
        
    } catch (error) {
        console.error(`Error getting document ID for ${storeName}/${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Update document description.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @param {string} description - New description text
 * @returns {Promise<number>} Number of rows updated
 * @throws {Error} If update operation fails
 */
async function updateDocumentDescription(storeName, fileName, description) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            UPDATE ${DOCUMENT_METADATA_TABLE}
            SET description_text = $3, updated_at = $4
            WHERE store_name = $1 AND file_name = $2
        `;
        
        const result = await client.query(query, [
            storeName,
            fileName,
            description || '',
            new Date().toISOString()
        ]);
        
        console.log(`Updated description for ${storeName}/${fileName}, rows affected: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Error updating description for ${storeName}/${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Delete document metadata.
 * Note: This will cascade delete to document_qna_embeddings and data_store tables
 * if they are set up with ON DELETE CASCADE.
 * @param {string} storeName - Data store name
 * @param {string} fileName - File name
 * @returns {Promise<number>} Number of rows deleted
 * @throws {Error} If delete operation fails
 */
async function deleteDocumentMetadata(storeName, fileName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            DELETE FROM ${DOCUMENT_METADATA_TABLE}
            WHERE store_name = $1 AND file_name = $2
        `;
        
        const result = await client.query(query, [storeName, fileName]);
        
        console.log(`Deleted metadata for ${storeName}/${fileName}, rows affected: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Error deleting metadata for ${storeName}/${fileName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Delete all metadata for a specific store.
 * @param {string} storeName - Data store name
 * @returns {Promise<number>} Number of rows deleted
 * @throws {Error} If delete operation fails
 */
async function deleteStoreMetadata(storeName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            DELETE FROM ${DOCUMENT_METADATA_TABLE}
            WHERE store_name = $1
        `;
        
        const result = await client.query(query, [storeName]);
        
        console.log(`Deleted all metadata for store: ${storeName}, rows affected: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Error deleting metadata for store ${storeName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * List all metadata for a specific store.
 * @param {string} storeName - Data store name
 * @returns {Promise<Array>} Array of metadata records
 * @throws {Error} If query operation fails
 */
async function listStoreMetadata(storeName) {
    const pool = await getVectorDBPool();
    const client = await pool.connect();
    try {
        const query = `
            SELECT id, store_name, file_name, file_path, file_type, description_text, created_at, updated_at
            FROM ${DOCUMENT_METADATA_TABLE}
            WHERE store_name = $1
            ORDER BY file_name ASC
        `;
        
        const result = await client.query(query, [storeName]);
        
        console.log(`Retrieved ${result.rows.length} metadata records for store: ${storeName}`);
        return result.rows;
        
    } catch (error) {
        console.error(`Error listing metadata for store ${storeName}:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

module.exports = {
    createDocumentMetadataTable,
    storeDocumentMetadata,
    getDocumentMetadata,
    getDocumentId,
    updateDocumentDescription,
    deleteDocumentMetadata,
    deleteStoreMetadata,
    listStoreMetadata
};
