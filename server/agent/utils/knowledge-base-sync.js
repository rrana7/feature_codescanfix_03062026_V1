// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Load environment variables
require('dotenv').config();

// Import interfaces
const aiInterface = require('../../interfaces/AI_Interface');
const pgInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');

/**
 * Create embedding vector for the generated description.
 * @param {string} text - Text to embed
 * @param {string} modelName - Embedding model name
 * @returns {Promise<number[]>} Embedding vector array
 * @throws {Error} If embedding generation fails
 */
async function createEmbedding(text, modelName) {
    const MODEL_LIMITS = {
        'cohere': 1800,
        'titan': 30000,
        'embeddinggemma': 8000, // ~2048 tokens
        'nomic-embed-text': 8000 // ~2048 tokens
    };
    
    let maxLength = 30000;
    for (const [key, limit] of Object.entries(MODEL_LIMITS)) {
        if (modelName.toLowerCase().includes(key)) {
            maxLength = limit;
            break;
        }
    }
    
    const truncatedText = text.length > maxLength 
        ? text.substring(0, maxLength) + '...' 
        : text;
    
    if (text.length > maxLength) {
        console.log(`    ⚠ Truncated text from ${text.length} to ${truncatedText.length} chars`);
    }
    
    console.log(`    Creating embedding (${truncatedText.length} chars)`);
    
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
 * Synchronize project overview to vector database.
 * Creates separate embeddings for projectSummary and keyObservations.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Object} documentation - Documentation object with projectSummary and keyObservations
 * @returns {Promise<boolean>} True if successful
 */
async function syncProjectOverviewToVectorDB(projectName, projectVersion, documentation) {
    console.log(`\nSyncing project overview to Vector DB: ${projectName} v${projectVersion}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        const modelName = process.env.AI_EMBED_MODEL_NAME;
        
        let successCount = 0;
        
        // Store projectSummary as separate embedding
        if (documentation.projectSummary && documentation.projectSummary.trim()) {
            const summaryText = documentation.projectSummary.trim();
            console.log(`    Creating embedding for project summary (${summaryText.length} chars)`);
            
            const summaryEmbedding = await createEmbedding(summaryText, modelName);
            
            await pgInterface.storeKnowledgeBaseEmbedding(
                vectorDBClient,
                projectName,
                projectVersion,
                null,
                'project_summary',
                summaryText,
                summaryEmbedding
            );
            
            console.log(`    ✓ Synced project summary`);
            successCount++;
        }
        
        // Store keyObservations as separate embedding
        if (documentation.keyObservations && documentation.keyObservations.trim()) {
            const observationsText = documentation.keyObservations.trim();
            console.log(`    Creating embedding for key observations (${observationsText.length} chars)`);
            
            const observationsEmbedding = await createEmbedding(observationsText, modelName);
            
            await pgInterface.storeKnowledgeBaseEmbedding(
                vectorDBClient,
                projectName,
                projectVersion,
                null,
                'project_observations',
                observationsText,
                observationsEmbedding
            );
            
            console.log(`    ✓ Synced key observations`);
            successCount++;
        }
        
        console.log(`✓ Successfully synced ${successCount} project overview embedding(s) to Vector DB`);
        return true;
        
    } catch (error) {
        console.error(`✗ Failed to sync project overview to Vector DB:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Synchronize node documentation to vector database.
 * Combines existing description and logicOverview from node documentation.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} flowName - Name of the parent data flow
 * @param {Object} node - Node object with id, name, type, description, logicOverview
 * @param {Object} lineage - Optional lineage object with {upstream: [{id, name}], downstream: [{id, name}]}
 * @returns {Promise<boolean>} True if successful
 */
async function syncNodeDocumentationToVectorDB(projectName, projectVersion, flowName, node, lineage = null) {
    console.log(`    Syncing node to Vector DB: ${node.name || node.id}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        const modelName = process.env.AI_EMBED_MODEL_NAME;
        
        // Combine existing description and logicOverview
        let description = `${node.description || ''} ${node.logicOverview || ''}`.trim();
        
        // Append lineage information if provided
        if (lineage && (lineage.upstream?.length > 0 || lineage.downstream?.length > 0)) {
            const lineageParts = [];
            
            if (lineage.upstream?.length > 0) {
                const upstreamNames = lineage.upstream.map(n => n.name).join(', ');
                lineageParts.push(`Data Source (Upstream): ${upstreamNames}`);
            }
            
            if (lineage.downstream?.length > 0) {
                const downstreamNames = lineage.downstream.map(n => n.name).join(', ');
                lineageParts.push(`Data Destination (Downstream): ${downstreamNames}`);
            }
            
            if (lineageParts.length > 0) {
                description = `${description}\n${lineageParts.join('\n')}`;
                console.log(`    ✓ Added lineage info: ${lineage.upstream?.length || 0} upstream, ${lineage.downstream?.length || 0} downstream`);
            }
        }
        
        console.log(`    ✓ Combined node description with lineage (${description.length} chars)`);
        
        // Create embedding
        const embedding = await createEmbedding(description, modelName);
        
        // Store in vector DB with metadata
        const descriptionType = `node;${node.id};${node.name || node.alias || node.id}`;
        await pgInterface.storeKnowledgeBaseEmbedding(
            vectorDBClient,
            projectName,
            projectVersion,
            flowName,
            descriptionType,
            description,
            embedding
        );
        
        console.log(`    ✓ Successfully synced node to Vector DB`);
        return true;
        
    } catch (error) {
        console.error(`    ✗ Failed to sync node to Vector DB:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Synchronize feature to vector database.
 * Uses existing featureDescription from requirements generation.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} flowName - Name of the parent data flow
 * @param {Object} feature - Feature object with featureName, featureDescription, userStories
 * @returns {Promise<boolean>} True if successful
 */
async function syncFeatureToVectorDB(projectName, projectVersion, flowName, feature) {
    console.log(`    Syncing feature to Vector DB: ${feature.featureName}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        const modelName = process.env.AI_EMBED_MODEL_NAME;
        
        // Use existing featureDescription directly
        const description = feature.featureDescription || '';
        
        console.log(`    ✓ Using existing feature description (${description.length} chars)`);
        
        // Create embedding
        const embedding = await createEmbedding(description, modelName);
        
        // Store in vector DB with metadata
        const descriptionType = `feature;${feature.featureName}`;
        await pgInterface.storeKnowledgeBaseEmbedding(
            vectorDBClient,
            projectName,
            projectVersion,
            flowName,
            descriptionType,
            description,
            embedding
        );
        
        console.log(`    ✓ Successfully synced feature to Vector DB`);
        return true;
        
    } catch (error) {
        console.error(`    ✗ Failed to sync feature to Vector DB:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Synchronize user story to vector database.
 * Uses existing vectorDescription from requirements generation.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} flowName - Name of the parent data flow
 * @param {string} featureName - Name of the parent feature
 * @param {Object} story - User story object with vectorDescription field
 * @returns {Promise<boolean>} True if successful
 */
async function syncUserStoryToVectorDB(projectName, projectVersion, flowName, featureName, story) {
    console.log(`        Syncing user story to Vector DB: ${story.storyId}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        const modelName = process.env.AI_EMBED_MODEL_NAME;
        
        // Use existing vectorDescription directly
        const description = story.vectorDescription || '';
        
        console.log(`        ✓ Using existing vector description (${description.length} chars)`);
        
        // Create embedding
        const embedding = await createEmbedding(description, modelName);
        
        // Store in vector DB with metadata
        const descriptionType = `story;${story.storyId};${featureName}`;
        await pgInterface.storeKnowledgeBaseEmbedding(
            vectorDBClient,
            projectName,
            projectVersion,
            flowName,
            descriptionType,
            description,
            embedding
        );
        
        console.log(`        ✓ Successfully synced user story to Vector DB`);
        return true;
        
    } catch (error) {
        console.error(`        ✗ Failed to sync user story to Vector DB:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Remove all knowledge base embeddings for a project.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @returns {Promise<boolean>} True if successful
 */
async function removeProjectKnowledgeBase(projectName, projectVersion) {
    console.log(`\nRemoving all knowledge base embeddings for: ${projectName} v${projectVersion}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        
        const deletedCount = await pgInterface.deleteKnowledgeBaseEmbeddings(
            vectorDBClient,
            projectName,
            projectVersion
        );
        
        console.log(`✓ Removed ${deletedCount} knowledge base embedding(s)`);
        return true;
        
    } catch (error) {
        console.error(`✗ Failed to remove knowledge base embeddings:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Remove feature and user story embeddings from vector database.
 * Used when regenerating requirements to avoid duplicates.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @returns {Promise<boolean>} True if successful
 */
async function removeFeaturesAndStoriesKnowledgeBase(projectName, projectVersion) {
    console.log(`\nRemoving feature and user story embeddings for: ${projectName} v${projectVersion}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        
        // Delete feature embeddings (description_type starts with 'feature;')
        const featureCount = await pgInterface.deleteKnowledgeBaseEmbeddings(
            vectorDBClient,
            projectName,
            projectVersion,
            undefined,
            'feature;%'
        );
        
        // Delete user story embeddings (description_type starts with 'story;')
        const storyCount = await pgInterface.deleteKnowledgeBaseEmbeddings(
            vectorDBClient,
            projectName,
            projectVersion,
            undefined,
            'story;%'
        );
        
        console.log(`✓ Removed ${featureCount} feature(s) and ${storyCount} user story/stories`);
        return true;
        
    } catch (error) {
        console.error(`✗ Failed to remove feature/story embeddings:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Remove knowledge base embeddings for a specific data flow.
 * Removes all nodes, features, and user stories associated with the flow.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} flowName - Name of the data flow
 * @returns {Promise<boolean>} True if successful
 */
async function removeFlowKnowledgeBase(projectName, projectVersion, flowName) {
    console.log(`\nRemoving knowledge base embeddings for flow: ${flowName}`);
    
    let vectorDBClient = null;
    
    try {
        vectorDBClient = await pgInterface.initializeVectorDB();
        
        // Delete all entities with this flowName
        const deletedCount = await pgInterface.deleteKnowledgeBaseEmbeddings(
            vectorDBClient,
            projectName,
            projectVersion,
            flowName
        );
        
        console.log(`✓ Removed ${deletedCount} knowledge base embedding(s) for flow ${flowName}`);
        return true;
        
    } catch (error) {
        console.error(`✗ Failed to remove flow knowledge base embeddings:`, error.message);
        return false;
        
    } finally {
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

module.exports = {
    createEmbedding,
    syncProjectOverviewToVectorDB,
    syncNodeDocumentationToVectorDB,
    syncFeatureToVectorDB,
    syncUserStoryToVectorDB,
    removeProjectKnowledgeBase,
    removeFlowKnowledgeBase,
    removeFeaturesAndStoriesKnowledgeBase
};
