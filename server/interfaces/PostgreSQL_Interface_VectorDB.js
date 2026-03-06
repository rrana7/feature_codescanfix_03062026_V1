// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { Client } = require('pg');
const { getPostgreSQLConfig } = require('../utilities/PostgreSQLConnector');

// Load environment variables
require('dotenv').config();

// Table name configuration from environment variables with fallback defaults
const AI_DATA_FLOW_EMBED_TABLE = process.env.AI_DATA_FLOW_EMBED_TABLE || 'data_flow_embeddings';
const AI_KNOWLEDGE_BASE_EMBED_TABLE = process.env.AI_KNOWLEDGE_BASE_EMBED_TABLE || 'knowledge_base_embeddings';

/**
 * Drop the data_flow_embeddings table for clean setup.
 * Creates its own connection, drops the table, and closes.
 * @returns {Promise<void>}
 */
async function dropVectorDBTable() {
    const config = await getPostgreSQLConfig();
    const client = new Client(config);
    
    try {
        await client.connect();
        await client.query(`DROP TABLE IF EXISTS ${AI_DATA_FLOW_EMBED_TABLE}`);
        console.log(`Vector database table dropped: ${AI_DATA_FLOW_EMBED_TABLE}`);

    } catch (error) {
        console.error('Vector database drop table error:', error.message);
        throw error;
    
    } finally {
        await client.end();
    }
}

/**
 * Initialize PostgreSQL connection with pgvector support.
 * Creates the data_flow_embeddings table if it doesn't exist.
 * @returns {Promise<Client>} PostgreSQL client instance
 * @throws {Error} If connection fails or table creation fails
 */
async function initializeVectorDB() {
    const config = await getPostgreSQLConfig();
    const client = new Client(config);
    
    await client.connect();
    console.log(`Vector database connected: ${process.env.AI_VECT_DB_NAME}`);
    
    // Ensure pgvector extension is enabled
    await client.query('CREATE EXTENSION IF NOT EXISTS vector');
    
    // Create table for storing data flow embeddings if it doesn't exist
    const includeDescription = process.env.AI_VECT_DB_STORE_DESCRIPTIONS === 'yes';
    const vectorDim = process.env.AI_VECT_DB_LENGTH || 1024;
    
    await client.query(`
        CREATE TABLE IF NOT EXISTS ${AI_DATA_FLOW_EMBED_TABLE} (
            id SERIAL PRIMARY KEY,
            project_name TEXT NOT NULL,
            project_version TEXT NOT NULL,
            data_flow_name TEXT NOT NULL,
            description_type TEXT NOT NULL DEFAULT 'general',
            ${includeDescription ? 'description_text TEXT,' : ''}
            embedding vector(${vectorDim}) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(project_name, project_version, data_flow_name, description_type)
        )
    `);
    
    // Create table for storing knowledge base embeddings (project, node, feature, user_story)
    await client.query(`
        CREATE TABLE IF NOT EXISTS ${AI_KNOWLEDGE_BASE_EMBED_TABLE} (
            id SERIAL PRIMARY KEY,
            project_name TEXT NOT NULL,
            project_version TEXT NOT NULL,
            data_flow_name TEXT,
            description_type TEXT NOT NULL,
            ${includeDescription ? 'description_text TEXT,' : ''}
            embedding vector(${vectorDim}) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(project_name, project_version, data_flow_name, description_type)
        )
    `);
    
    console.log(`Vector database tables initialized - dimensions: ${vectorDim}, descriptions: ${includeDescription ? 'enabled' : 'disabled'}`);
    
    return client;
}

/**
 * Store data flow embedding in PostgreSQL vector database.
 * Stores only the embedding and metadata needed to retrieve full record from MongoDB.
 * Upserts record based on unique constraint (project_name, project_version, data_flow_name, description_type).
 * @param {Client} client - PostgreSQL client instance
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {number[]} embedding - Embedding vector array
 * @param {string} descriptionType - Type of description (business, technical, functional, keywords)
 * @param {string} description - Optional plaintext description for debugging
 * @returns {Promise<number>} ID of the inserted/updated record
 * @throws {Error} If database operation fails
 */
async function storeDataFlowEmbedding(client, projectName, projectVersion, dataFlowName, embedding, descriptionType = 'General', description = null) {
    try {
        const includeDescription = process.env.AI_VECT_DB_STORE_DESCRIPTIONS === 'yes' && description;
        
        const query = includeDescription ? `
            INSERT INTO ${AI_DATA_FLOW_EMBED_TABLE} 
                (project_name, project_version, data_flow_name, description_type, embedding, description_text)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (project_name, project_version, data_flow_name, description_type) 
            DO UPDATE SET 
                embedding = EXCLUDED.embedding,
                description_text = EXCLUDED.description_text,
                created_at = CURRENT_TIMESTAMP
            RETURNING id
        ` : `
            INSERT INTO ${AI_DATA_FLOW_EMBED_TABLE} 
                (project_name, project_version, data_flow_name, description_type, embedding)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (project_name, project_version, data_flow_name, description_type) 
            DO UPDATE SET 
                embedding = EXCLUDED.embedding,
                created_at = CURRENT_TIMESTAMP
            RETURNING id
        `;
        
        const values = includeDescription ? [
            projectName,
            projectVersion,
            dataFlowName,
            descriptionType,
            JSON.stringify(embedding),
            description
        ] : [
            projectName,
            projectVersion,
            dataFlowName,
            descriptionType,
            JSON.stringify(embedding)
        ];
        
        const result = await client.query(query, values);
        console.log(`Vector database stored embedding - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}, type: ${descriptionType}, id: ${result.rows[0].id}`);
        return result.rows[0].id;
        
    } catch (error) {
        console.error(`Vector database store error - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}, type: ${descriptionType}:`, error.message);
        throw error;
    }
}

/**
 * Search for similar data flows using vector similarity search.
 * Returns metadata needed to retrieve full records from MongoDB.
 * @param {Client} client - PostgreSQL client instance
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {number} limit - Maximum number of results to return
 * @param {number} threshold - Minimum similarity threshold (0-1)
 * @param {string} projectName - Optional project name filter
 * @param {string} projectVersion - Optional project version filter
 * @returns {Promise<Array>} Array of metadata objects with similarity scores for MongoDB retrieval
 * @throws {Error} If search operation fails
 */
async function searchSimilarDataFlows(client, queryEmbedding, limit = 5, threshold = 0.7, projectName = null, projectVersion = null) {
    try {
        // Debug: Check total records first
        if (process.env.AI_RAG_SEARCH_DEBUG_TOOLS === 'yes') {
            let countQuery = `SELECT COUNT(*) FROM ${AI_DATA_FLOW_EMBED_TABLE}`;
            const countParams = [];
            if (projectName && projectVersion) {
                countQuery += ' WHERE project_name = $1 AND project_version = $2';
                countParams.push(projectName, projectVersion);
            }
            const countResult = await client.query(countQuery, countParams);
            console.log(`[RAG Debug] Total embeddings: ${countResult.rows[0].count}${projectName ? ` (${projectName} v${projectVersion})` : ' (all projects)'}`);
        }

        // Build WHERE clause dynamically based on filters
        // Put project filters FIRST to ensure index is used before similarity check
        const whereConditions = [];
        const queryParams = [];
        let paramCount = 0;
        
        if (projectName) {
            paramCount++;
            whereConditions.push(`project_name = $${paramCount}`);
            queryParams.push(projectName);
        }
        
        if (projectVersion) {
            paramCount++;
            whereConditions.push(`project_version = $${paramCount}`);
            queryParams.push(projectVersion);
        }
        
        // Add similarity threshold check after indexed columns
        paramCount++;
        whereConditions.push(`1 - (embedding <=> $${paramCount}::vector) >= $${paramCount + 1}`);
        queryParams.push(JSON.stringify(queryEmbedding), threshold);
        paramCount++;
        
        queryParams.push(limit); // Add limit as last parameter
        
        // Determine which parameter contains the embedding vector
        const embeddingParamIndex = projectName && projectVersion ? 3 : projectName || projectVersion ? 2 : 1;
        
        const query = `
            SELECT 
                id,
                project_name,
                project_version,
                data_flow_name,
                description_type,
                1 - (embedding <=> $${embeddingParamIndex}::vector) as similarity
            FROM ${AI_DATA_FLOW_EMBED_TABLE}
            WHERE ${whereConditions.join(' AND ')}
            ORDER BY embedding <=> $${embeddingParamIndex}::vector
            LIMIT $${paramCount + 1}
        `;
        
        const result = await client.query(query, queryParams);
        
        // Debug: Show all results regardless of threshold
        if (process.env.AI_RAG_SEARCH_DEBUG_TOOLS === 'yes') {
            // Build WHERE clause for debug query
            const debugWhereConditions = [];
            const debugParams = [JSON.stringify(queryEmbedding)];
            if (projectName) {
                debugWhereConditions.push(`project_name = $${debugParams.length + 1}`);
                debugParams.push(projectName);
            }
            if (projectVersion) {
                debugWhereConditions.push(`project_version = $${debugParams.length + 1}`);
                debugParams.push(projectVersion);
            }
            
            const whereClause = debugWhereConditions.length > 0 ? `WHERE ${debugWhereConditions.join(' AND ')}` : '';
            
            const allQuery = `
                SELECT 
                    data_flow_name,
                    project_name,
                    project_version,
                    description_type,
                    1 - (embedding <=> $1::vector) as similarity
                FROM ${AI_DATA_FLOW_EMBED_TABLE}
                ${whereClause}
                ORDER BY embedding <=> $1::vector
                LIMIT 5
            `;
            const allResults = await client.query(allQuery, debugParams);
            const resultLines = allResults.rows.map(r => 
                `  ${r.data_flow_name} [${r.description_type}]: ${r.similarity?.toFixed(4)} ${r.similarity >= threshold ? '✓' : '✗'}`
            );
            const projectInfo = projectName ? `${projectName} v${projectVersion}` : 'all projects';
            console.log(`[RAG Debug] Top ${allResults.rows.length} search results (${projectInfo}, threshold: ${threshold}):\n${resultLines.join('\n')}`);
        }
        
        return result.rows;
        
    } catch (error) {
        console.error('Vector database search error:', error.message);
        throw error;
    }
}

/**
 * Delete data flow embeddings from PostgreSQL vector database.
 * Removes all embedding records for a specific data flow.
 * @param {Client} client - PostgreSQL client instance
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @returns {Promise<number>} Number of records deleted
 * @throws {Error} If database operation fails
 */
async function deleteDataFlowEmbeddings(client, projectName, projectVersion, dataFlowName) {
    try {
        const query = `
            DELETE FROM ${AI_DATA_FLOW_EMBED_TABLE}
            WHERE project_name = $1 
              AND project_version = $2 
              AND data_flow_name = $3
        `;
        
        const result = await client.query(query, [projectName, projectVersion, dataFlowName]);
        
        console.log(`Vector database deleted embeddings - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}, count: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Vector database delete error - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}:`, error.message);
        throw error;
    }
}

/**
 * Get data flow description from Vector DB.
 * @param {Client} client - PostgreSQL client instance
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} descriptionType - Type of description (default: 'business')
 * @returns {Promise<string|null>} Description text or null if not found
 */
async function getDataFlowDescription(client, projectName, projectVersion, dataFlowName, descriptionType = 'Business') {
    try {
        const includeDescription = process.env.AI_VECT_DB_STORE_DESCRIPTIONS === 'yes';
        
        if (!includeDescription) {
            console.warn('Vector database descriptions are disabled. Enable AI_VECT_DB_STORE_DESCRIPTIONS=yes to store descriptions.');
            return null;
        }
        
        const query = `
            SELECT description_text
            FROM ${AI_DATA_FLOW_EMBED_TABLE}
            WHERE project_name = $1 
                AND project_version = $2 
                AND data_flow_name = $3 
                AND description_type = $4
            LIMIT 1
        `;
        
        const result = await client.query(query, [projectName, projectVersion, dataFlowName, descriptionType]);
        
        if (result.rows.length > 0) {
            console.log(`Vector database retrieved description - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}, type: ${descriptionType}`);
            return result.rows[0].description_text;
        } else {
            console.log(`Vector database no description found - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}, type: ${descriptionType}`);
            return null;
        }
        
    } catch (error) {
        console.error(`Vector database get description error - project: ${projectName} v${projectVersion}, flow: ${dataFlowName}, type: ${descriptionType}:`, error.message);
        throw error;
    }
}

/**
 * Store knowledge base embedding in PostgreSQL vector database.
 * Stores embeddings for project overviews, nodes, features, and user stories.
 * Description type format:
 * - 'project' for project-level
 * - 'node;{nodeId};{nodeName}' for nodes
 * - 'feature;{featureName}' for features
 * - 'story;{storyId};{featureName}' for user stories
 * @param {Client} client - PostgreSQL client instance
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow (null for project-level)
 * @param {string} descriptionType - Description type encoding entity info
 * @param {string} description - Description text to embed
 * @param {number[]} embedding - Embedding vector array
 * @returns {Promise<number>} ID of the inserted/updated record
 * @throws {Error} If database operation fails
 */
async function storeKnowledgeBaseEmbedding(client, projectName, projectVersion, dataFlowName, descriptionType, description, embedding) {
    try {
        const includeDescription = process.env.AI_VECT_DB_STORE_DESCRIPTIONS === 'yes' && description;
        
        const query = includeDescription ? `
            INSERT INTO ${AI_KNOWLEDGE_BASE_EMBED_TABLE} 
                (project_name, project_version, data_flow_name, description_type, description_text, embedding)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (project_name, project_version, data_flow_name, description_type) 
            DO UPDATE SET 
                description_text = EXCLUDED.description_text,
                embedding = EXCLUDED.embedding,
                created_at = CURRENT_TIMESTAMP
            RETURNING id
        ` : `
            INSERT INTO ${AI_KNOWLEDGE_BASE_EMBED_TABLE} 
                (project_name, project_version, data_flow_name, description_type, embedding)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (project_name, project_version, data_flow_name, description_type) 
            DO UPDATE SET 
                embedding = EXCLUDED.embedding,
                created_at = CURRENT_TIMESTAMP
            RETURNING id
        `;
        
        const values = includeDescription ? [
            projectName,
            projectVersion,
            dataFlowName,
            descriptionType,
            description,
            JSON.stringify(embedding)
        ] : [
            projectName,
            projectVersion,
            dataFlowName,
            descriptionType,
            JSON.stringify(embedding)
        ];
        
        const result = await client.query(query, values);
        console.log(`Vector DB stored KB embedding - project: ${projectName} v${projectVersion}, flow: ${dataFlowName || 'project'}, type: ${descriptionType}, id: ${result.rows[0].id}`);
        return result.rows[0].id;
        
    } catch (error) {
        console.error(`Vector DB store error - flow: ${dataFlowName || 'project'}, type: ${descriptionType}:`, error.message);
        throw error;
    }
}

/**
 * Search knowledge base using vector similarity search.
 * @param {Client} client - PostgreSQL client instance
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {string} dataFlowName - Optional data flow name filter (null to search only project-level, undefined to search all)
 * @param {number} limit - Maximum number of results to return
 * @param {number} threshold - Minimum similarity threshold (0-1)
 * @param {string} projectName - Optional project name filter
 * @param {string} projectVersion - Optional project version filter
 * @returns {Promise<Array>} Array of knowledge base entries with similarity scores
 * @throws {Error} If search operation fails
 */
async function searchKnowledgeBase(client, queryEmbedding, dataFlowName = undefined, limit = 5, threshold = 0.7, projectName = null, projectVersion = null) {
    try {
        // Debug: Check total records
        if (process.env.AI_RAG_SEARCH_DEBUG_TOOLS === 'yes') {
            let countQuery = `SELECT COUNT(*) FROM ${AI_KNOWLEDGE_BASE_EMBED_TABLE}`;
            const countParams = [];
            const countConditions = [];
            
            if (projectName && projectVersion) {
                countConditions.push(`project_name = $${countParams.length + 1}`);
                countParams.push(projectName);
                countConditions.push(`project_version = $${countParams.length + 1}`);
                countParams.push(projectVersion);
            }
            if (dataFlowName !== undefined) {
                if (dataFlowName === null) {
                    countConditions.push('data_flow_name IS NULL');
                } else {
                    countConditions.push(`data_flow_name = $${countParams.length + 1}`);
                    countParams.push(dataFlowName);
                }
            }
            
            if (countConditions.length > 0) {
                countQuery += ' WHERE ' + countConditions.join(' AND ');
            }
            
            const countResult = await client.query(countQuery, countParams);
            const filterDesc = [
                projectName ? `${projectName} v${projectVersion}` : 'all projects',
                dataFlowName !== undefined ? (dataFlowName || 'project-level') : 'all flows'
            ].join(', ');
            console.log(`[RAG Debug] Total KB embeddings: ${countResult.rows[0].count} (${filterDesc})`);
        }

        // Build WHERE clause with indexed columns first
        const whereConditions = [];
        const queryParams = [];
        let paramCount = 0;
        
        if (projectName) {
            paramCount++;
            whereConditions.push(`project_name = $${paramCount}`);
            queryParams.push(projectName);
        }
        
        if (projectVersion) {
            paramCount++;
            whereConditions.push(`project_version = $${paramCount}`);
            queryParams.push(projectVersion);
        }
        
        if (dataFlowName !== undefined) {
            if (dataFlowName === null) {
                whereConditions.push('data_flow_name IS NULL');
            } else {
                paramCount++;
                whereConditions.push(`data_flow_name = $${paramCount}`);
                queryParams.push(dataFlowName);
            }
        }
        
        // Add similarity threshold check
        paramCount++;
        whereConditions.push(`1 - (embedding <=> $${paramCount}::vector) >= $${paramCount + 1}`);
        queryParams.push(JSON.stringify(queryEmbedding), threshold);
        paramCount++;
        
        queryParams.push(limit); // Add limit as last parameter
        
        // Determine embedding parameter index
        const embeddingParamIndex = queryParams.length - 1 - 1; // Before threshold and limit
        
        const query = `
            SELECT 
                id,
                project_name,
                project_version,
                data_flow_name,
                description_type,
                1 - (embedding <=> $${embeddingParamIndex}::vector) as similarity
            FROM ${AI_KNOWLEDGE_BASE_EMBED_TABLE}
            ${whereConditions.length > 0 ? 'WHERE ' + whereConditions.join(' AND ') : ''}
            ORDER BY embedding <=> $${embeddingParamIndex}::vector
            LIMIT $${paramCount + 1}
        `;
        
        const result = await client.query(query, queryParams);
        
        // Debug: Show results
        if (process.env.AI_RAG_SEARCH_DEBUG_TOOLS === 'yes') {
            const resultLines = result.rows.map(r => 
                `  [${r.data_flow_name || 'project'}] ${r.description_type}: ${r.similarity?.toFixed(4)} ${r.similarity >= threshold ? '✓' : '✗'}`
            );
            console.log(`[RAG Debug] Knowledge base search results (threshold: ${threshold}):\n${resultLines.join('\n')}`);
        }
        
        return result.rows;
        
    } catch (error) {
        console.error('Knowledge base search error:', error.message);
        throw error;
    }
}

/**
 * Delete knowledge base embeddings with optional filters.
 * @param {Client} client - PostgreSQL client instance
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Optional data flow name filter (use undefined to skip, null to match NULL values)
 * @param {string} descriptionTypePattern - Optional description type pattern for LIKE matching (e.g., 'node%', 'story%')
 * @returns {Promise<number>} Number of records deleted
 * @throws {Error} If database operation fails
 */
async function deleteKnowledgeBaseEmbeddings(client, projectName, projectVersion, dataFlowName = undefined, descriptionTypePattern = null) {
    try {
        const whereConditions = ['project_name = $1', 'project_version = $2'];
        const values = [projectName, projectVersion];
        
        if (dataFlowName !== undefined) {
            if (dataFlowName === null) {
                whereConditions.push('data_flow_name IS NULL');
            } else {
                whereConditions.push(`data_flow_name = $${values.length + 1}`);
                values.push(dataFlowName);
            }
        }
        
        if (descriptionTypePattern) {
            whereConditions.push(`description_type LIKE $${values.length + 1}`);
            values.push(descriptionTypePattern);
        }
        
        const query = `
            DELETE FROM ${AI_KNOWLEDGE_BASE_EMBED_TABLE}
            WHERE ${whereConditions.join(' AND ')}
        `;
        
        const result = await client.query(query, values);
        
        const filterDesc = [
            dataFlowName !== undefined ? (dataFlowName || 'project-level') : 'all flows',
            descriptionTypePattern || 'all types'
        ].join(', ');
        console.log(`Vector DB deleted KB embeddings - project: ${projectName} v${projectVersion}, filter: ${filterDesc}, count: ${result.rowCount}`);
        return result.rowCount;
        
    } catch (error) {
        console.error(`Vector DB delete KB error - project: ${projectName} v${projectVersion}:`, error.message);
        throw error;
    }
}

/**
 * Get knowledge base description from Vector DB.
 * @param {Client} client - PostgreSQL client instance
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Data flow name (null for project-level)
 * @param {string} descriptionType - Description type
 * @returns {Promise<string|null>} Description text or null if not found
 */
async function getKnowledgeBaseDescription(client, projectName, projectVersion, dataFlowName, descriptionType) {
    try {
        const includeDescription = process.env.AI_VECT_DB_STORE_DESCRIPTIONS === 'yes';
        
        if (!includeDescription) {
            console.warn('Vector database descriptions are disabled. Enable AI_VECT_DB_STORE_DESCRIPTIONS=yes to store descriptions.');
            return null;
        }
        
        const query = `
            SELECT description_text
            FROM ${AI_KNOWLEDGE_BASE_EMBED_TABLE}
            WHERE project_name = $1 
                AND project_version = $2 
                AND data_flow_name ${dataFlowName === null ? 'IS NULL' : '= $3'}
                AND description_type = $${dataFlowName === null ? '3' : '4'}
            LIMIT 1
        `;
        
        const params = dataFlowName === null 
            ? [projectName, projectVersion, descriptionType]
            : [projectName, projectVersion, dataFlowName, descriptionType];
        
        const result = await client.query(query, params);
        
        if (result.rows.length > 0) {
            console.log(`Vector DB retrieved KB description - flow: ${dataFlowName || 'project'}, type: ${descriptionType}`);
            return result.rows[0].description_text;
        } else {
            console.log(`Vector DB no KB description found - flow: ${dataFlowName || 'project'}, type: ${descriptionType}`);
            return null;
        }
        
    } catch (error) {
        console.error(`Vector DB get KB description error - flow: ${dataFlowName || 'project'}, type: ${descriptionType}:`, error.message);
        throw error;
    }
}

/**
 * Close PostgreSQL connection.
 * @param {Client} client - PostgreSQL client instance
 * @returns {Promise<void>}
 */
async function closeConnection(client) {
    if (client) {
        await client.end();
        console.log('Vector database connection closed');
    }
}

module.exports = {
    dropVectorDBTable,
    initializeVectorDB,
    storeDataFlowEmbedding,
    searchSimilarDataFlows,
    deleteDataFlowEmbeddings,
    getDataFlowDescription,
    storeKnowledgeBaseEmbedding,
    searchKnowledgeBase,
    deleteKnowledgeBaseEmbeddings,
    getKnowledgeBaseDescription,
    closeConnection
};
