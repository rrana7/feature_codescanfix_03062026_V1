// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const postgresInterface = require('../../interfaces/PostgreSQL_Interface_DocumentQnA');
const mongoInterface = require('../../interfaces/MongoDB_Interface_DataStores');
const aiInterface = require('../../interfaces/AI_Interface');

/**
 * Analyze query complexity to determine optimal number of chunks to retrieve.
 * Simple queries: short, specific questions (3 chunks)
 * Medium queries: general questions or multiple topics (5 chunks)
 * Complex queries: broad, analytical, or multi-faceted questions (10 chunks)
 * @param {string} query - The search query
 * @returns {number} Optimal chunk limit
 */
function determineChunkLimit(query) {
    const queryLength = query.split(' ').length;
    
    // Simple query indicators
    const simplePatterns = [
        /^(what|when|where|who|which)\s+(is|are|was|were)\s+/i,  // Simple factual questions
        /^(how many|how much)/i,  // Counting questions
        /^(list|name|show)\s+/i   // Simple listing requests
    ];
    
    // Complex query indicators
    const complexPatterns = [
        /\b(compare|contrast|analyze|evaluate|discuss|explain why)\b/i,  // Analytical
        /\b(and|or|but)\b.*\b(and|or|but)\b/i,  // Multiple conjunctions
        /\b(relationship|correlation|impact|effect|cause|consequence)\b/i,  // Relational
        /\b(overall|comprehensive|detailed|complete)\b/i  // Broad scope
    ];
    
    // Check for complex patterns
    for (const pattern of complexPatterns) {
        if (pattern.test(query)) {
            return 10;  // Complex query
        }
    }
    
    // Check for simple patterns
    for (const pattern of simplePatterns) {
        if (pattern.test(query)) {
            return 3;  // Simple query
        }
    }
    
    // Check query length
    if (queryLength <= 5) {
        return 3;  // Short query = likely simple
    } else if (queryLength >= 15) {
        return 10;  // Long query = likely complex
    }
    
    return 5;  // Medium complexity (default)
}

/**
 * Creates a tool for searching document chunks using semantic similarity.
 * Dynamically adjusts chunk retrieval based on query complexity.
 * @returns {Tool} LangChain tool instance
 */
function createSearchQnADocumentsTool() {
    return tool(
        async ({ query, document_ids, limit }, config) => {
            try {
                const projectName = config?.configurable?.project_name;
                const projectVersion = config?.configurable?.project_version;
                
                if (!projectName || !projectVersion) {
                    return JSON.stringify({
                        error: 'Project context not available. Unable to search documents.'
                    });
                }
                
                // If document_ids provided, verify project has access to the stores and files
                let storeNameFilter = null;
                if (document_ids && document_ids.length > 0) {
                    // For now, we only support filtering by store name (not individual files)
                    // Extract unique store names from document IDs
                    const storeNames = new Set();
                    
                    for (const docId of document_ids) {
                        // Parse documentId format: storeName/fileName
                        const [storeName, fileName] = docId.split('/');
                        
                        if (!storeName || !fileName) {
                            return JSON.stringify({
                                error: `Invalid document ID format: ${docId}. Expected format: storeName/fileName`
                            });
                        }
                        
                        storeNames.add(storeName);
                        
                        // Check if project has access to this store
                        const hasAccess = await mongoInterface.hasProjectAccess(storeName, projectName, projectVersion);
                        
                        if (!hasAccess) {
                            return JSON.stringify({
                                error: `Access denied to document: ${docId}`
                            });
                        }
                        
                        // Verify file exists
                        const file = await mongoInterface.getFile(storeName, fileName);
                        
                        if (!file) {
                            return JSON.stringify({
                                error: `Document not found: ${docId}`
                            });
                        }
                    }
                    
                    // If all documents are from the same store, filter by that store
                    if (storeNames.size === 1) {
                        storeNameFilter = [...storeNames][0];
                    }
                }
                
                // Determine optimal chunk limit based on query complexity if not specified
                const chunkLimit = limit || determineChunkLimit(query);
                
                console.log(`[Search Q&A] Query complexity analysis: retrieving ${chunkLimit} chunks`);
                console.log(`[Search Q&A] Query: "${query}"`);
                
                // Generate query embedding
                const embeddingsModel = aiInterface.createEmbeddingsModel();
                const queryEmbedding = await embeddingsModel.embedQuery(query);
                
                // Search threshold from environment or default
                const threshold = parseFloat(process.env.AI_RAG_SEARCH_SIMILARITY_THRESHOLD || '0.4');
                
                // Search document chunks
                const results = await postgresInterface.searchDocumentChunks(
                    queryEmbedding,
                    storeNameFilter,
                    chunkLimit,
                    threshold
                );
                
                if (!results || results.length === 0) {
                    return JSON.stringify({
                        message: 'No relevant document chunks found for this query.',
                        query: query,
                        chunks: []
                    });
                }
                
                // Format results for agent consumption
                // Results already have store_name, file_name, file_path from PostgreSQL
                const formattedResults = results.map(result => ({
                    documentId: `${result.store_name}/${result.file_name}`,
                    storeName: result.store_name,
                    fileName: result.file_name,
                    filePath: result.file_path,
                    chunkIndex: result.chunk_index,
                    chunkText: result.chunk_text,
                    pageNumber: result.page_number,
                    similarity: result.similarity.toFixed(4)
                }));
                
                return JSON.stringify({
                    message: `Found ${results.length} relevant chunk(s) (complexity: ${chunkLimit === 3 ? 'simple' : chunkLimit === 5 ? 'medium' : 'complex'})`,
                    query: query,
                    totalChunks: results.length,
                    threshold: threshold,
                    chunkLimit: chunkLimit,
                    chunks: formattedResults
                }, null, 2);
                
            } catch (error) {
                console.error('Error in search_qna_documents tool:', error);
                return JSON.stringify({
                    error: `Failed to search documents: ${error.message}`
                });
            }
        },
        {
            name: 'search_qna_documents',
            description: `Searches for relevant passages within Q&A documents using semantic similarity. Dynamically adjusts the number of chunks retrieved based on query complexity:
- Simple queries (factual, counting): 3 chunks
- Medium queries (general questions): 5 chunks  
- Complex queries (analytical, multi-faceted): 10 chunks

Use this tool when:
- User asks a question about document content
- User wants to find specific information in documents
- User needs to locate relevant passages before getting a detailed answer
- User wants to see what documents contain information on a topic

Parameters:
- query: The search question or topic (required)
- document_ids: Optional array of specific document IDs (format: storeName/fileName) to search within
- limit: Optional manual override for number of chunks (defaults to automatic determination)

Returns:
- Array of relevant text chunks with similarity scores
- Source citations (storeName, fileName, chunkIndex, pageNumber)
- Query complexity assessment
- Similarity threshold used

Note: Use this for finding relevant passages. For direct question answering with AI-generated responses, use the answer_qna_question tool instead.`,
            schema: z.object({
                query: z.string().describe('The search question or topic to find in documents'),
                document_ids: z.array(z.string()).optional().describe('Optional: specific document IDs (format: storeName/fileName) to search within. If omitted, searches all accessible documents.'),
                limit: z.number().optional().describe('Optional: manual override for number of chunks to retrieve (overrides automatic complexity detection)')
            })
        }
    );
}

module.exports = {
    createSearchQnADocumentsTool
};
