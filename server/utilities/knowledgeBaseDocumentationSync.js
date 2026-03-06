// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const knowledgeBaseSync = require('../agent/utils/knowledge-base-sync.js');

/**
 * Sync project documentation to knowledge base vector DB.
 * Removes old embeddings and creates new ones for project overview and all nodes.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Object} documentation - Documentation object with projectSummary, keyObservations, dataFlowDocumentation
 * @param {Array} dataFlows - Optional array of raw dataflow objects with {name, description, data} for lineage extraction
 * @returns {Promise<void>}
 */
async function syncProjectDocumentationToKnowledgeBase(projectName, projectVersion, documentation, dataFlows = null) {
    console.log(`Cleaning up old knowledge base embeddings for ${projectName}/${projectVersion}...`);
    
    try {
        // Remove project and node embeddings (will be re-created below)
        await knowledgeBaseSync.removeProjectKnowledgeBase(projectName, projectVersion);
    } catch (cleanupError) {
        console.error(`⚠ Knowledge base cleanup failed (non-fatal):`, cleanupError.message);
    }

    // Sync to vector database - project overview
    console.log(`Syncing knowledge base to Vector DB for ${projectName}/${projectVersion}...`);
    
    try {
        // Sync project overview
        await knowledgeBaseSync.syncProjectOverviewToVectorDB(
            projectName,
            projectVersion,
            documentation
        );
        
        // Build lineage map from raw dataFlows if provided
        const lineageMap = {};
        if (dataFlows && Array.isArray(dataFlows)) {
            for (const df of dataFlows) {
                try {
                    const flowData = JSON.parse(df.data?.flow || '{}');
                    const edges = flowData.edges || [];
                    const nodes = flowData.nodes || [];
                    
                    // Create node name lookup
                    const nodeNameMap = {};
                    nodes.forEach(node => {
                        const alias = node.data?.props?.alias || node.id;
                        nodeNameMap[node.id] = alias;
                    });
                    
                    // Build upstream/downstream map
                    lineageMap[df.name] = {};
                    edges.forEach(edge => {
                        const sourceId = edge.source;
                        const targetId = edge.target;
                        
                        // Track downstream connections (targets)
                        if (!lineageMap[df.name][sourceId]) {
                            lineageMap[df.name][sourceId] = { upstream: [], downstream: [] };
                        }
                        lineageMap[df.name][sourceId].downstream.push({
                            id: targetId,
                            name: nodeNameMap[targetId] || targetId
                        });
                        
                        // Track upstream connections (sources)
                        if (!lineageMap[df.name][targetId]) {
                            lineageMap[df.name][targetId] = { upstream: [], downstream: [] };
                        }
                        lineageMap[df.name][targetId].upstream.push({
                            id: sourceId,
                            name: nodeNameMap[sourceId] || sourceId
                        });
                    });
                } catch (parseError) {
                    console.error(`⚠ Failed to parse flow data for lineage: ${df.name}`, parseError.message);
                }
            }
        }
        
        // Sync all nodes from all flows
        if (documentation.dataFlowDocumentation && documentation.dataFlowDocumentation.length > 0) {
            for (const flowDoc of documentation.dataFlowDocumentation) {
                if (flowDoc.nodes && flowDoc.nodes.length > 0) {
                    console.log(`  Syncing ${flowDoc.nodes.length} nodes from flow: ${flowDoc.flowName}`);
                    const flowLineage = lineageMap[flowDoc.flowName] || {};
                    
                    for (const node of flowDoc.nodes) {
                        // Get lineage for this node
                        const nodeLineage = flowLineage[node.id] || { upstream: [], downstream: [] };
                        
                        await knowledgeBaseSync.syncNodeDocumentationToVectorDB(
                            projectName,
                            projectVersion,
                            flowDoc.flowName,
                            node,
                            nodeLineage
                        );
                    }
                }
            }
        }
        
        console.log(`✓ Knowledge base sync completed for ${projectName}/${projectVersion}`);
    } catch (vectorError) {
        console.error(`⚠ Knowledge base sync failed (non-fatal):`, vectorError.message);
        // Don't fail the job if vector sync fails
    }
}

/**
 * Sync user stories (features and stories) to knowledge base vector DB.
 * Removes old feature/story embeddings and creates new ones.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Object} userStories - User stories object with dataFlows[{features[{userStories[]}]}]
 * @returns {Promise<void>}
 */
async function syncUserStoriesToKnowledgeBase(projectName, projectVersion, userStories) {
    console.log(`Cleaning up old feature/story embeddings for ${projectName}/${projectVersion}...`);
    
    try {
        await knowledgeBaseSync.removeFeaturesAndStoriesKnowledgeBase(projectName, projectVersion);
    } catch (cleanupError) {
        console.error(`⚠ Feature/story cleanup failed (non-fatal):`, cleanupError.message);
    }

    // Sync features and user stories to vector database
    console.log(`Syncing features and user stories to Vector DB for ${projectName}/${projectVersion}...`);
    
    try {
        if (userStories.dataFlows && userStories.dataFlows.length > 0) {
            for (const dataFlow of userStories.dataFlows) {
                const flowName = dataFlow.dataFlowName;
                
                if (dataFlow.features && dataFlow.features.length > 0) {
                    console.log(`  Syncing ${dataFlow.features.length} features from flow: ${flowName}`);
                    
                    for (const feature of dataFlow.features) {
                        // Sync feature
                        await knowledgeBaseSync.syncFeatureToVectorDB(
                            projectName,
                            projectVersion,
                            flowName,
                            feature
                        );
                        
                        // Sync user stories within this feature
                        if (feature.userStories && feature.userStories.length > 0) {
                            console.log(`    Syncing ${feature.userStories.length} user stories from feature: ${feature.featureName}`);
                            
                            for (const story of feature.userStories) {
                                await knowledgeBaseSync.syncUserStoryToVectorDB(
                                    projectName,
                                    projectVersion,
                                    flowName,
                                    feature.featureName,
                                    story
                                );
                            }
                        }
                    }
                }
            }
        }
        
        console.log(`✓ Features and user stories sync completed for ${projectName}/${projectVersion}`);
    } catch (vectorError) {
        console.error(`⚠ Features/user stories sync failed (non-fatal):`, vectorError.message);
        // Don't fail the job if vector sync fails
    }
}

/**
 * Sync a single user story to knowledge base vector DB (for incremental updates).
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @param {string} featureName - Name of the feature
 * @param {Object} story - User story object
 * @returns {Promise<void>}
 */
async function syncSingleUserStoryToKnowledgeBase(projectName, projectVersion, dataFlowName, featureName, story) {
    try {
        await knowledgeBaseSync.syncUserStoryToVectorDB(
            projectName,
            projectVersion,
            dataFlowName,
            featureName,
            story
        );
    } catch (err) {
        console.error(`⚠ Incremental vector sync failed for story ${story.storyId}:`, err.message);
        throw err;
    }
}

/**
 * Remove all knowledge base embeddings for a specific data flow.
 * This includes nodes, features, and user stories for the flow.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @returns {Promise<void>}
 */
async function removeFlowKnowledgeBase(projectName, projectVersion, dataFlowName) {
    try {
        await knowledgeBaseSync.removeFlowKnowledgeBase(projectName, projectVersion, dataFlowName);
    } catch (err) {
        console.error(`⚠ Knowledge base cleanup failed for flow ${dataFlowName}:`, err.message);
        throw err;
    }
}

module.exports = {
    syncProjectDocumentationToKnowledgeBase,
    syncUserStoriesToKnowledgeBase,
    syncSingleUserStoryToKnowledgeBase,
    removeFlowKnowledgeBase
};
