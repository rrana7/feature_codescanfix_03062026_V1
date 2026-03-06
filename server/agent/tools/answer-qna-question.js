// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const postgresInterface = require('../../interfaces/PostgreSQL_Interface_DocumentQnA');
const mongoInterface = require('../../interfaces/MongoDB_Interface_DataStores');
const aiInterface = require('../../interfaces/AI_Interface');

/**
 * Analyze query complexity to determine optimal number of chunks for RAG.
 * @param {string} question - The question to analyze
 * @returns {number} Optimal chunk limit
 */
function determineChunkLimit(question) {
    const questionLength = question.split(' ').length;
    
    // Complex query indicators
    const complexPatterns = [
        /\b(compare|contrast|analyze|evaluate|discuss|explain why|summarize|describe)\b/i,
        /\b(relationship|correlation|impact|effect|cause|consequence)\b/i,
        /\b(overall|comprehensive|detailed|complete|all)\b/i
    ];
    
    // Check for complex patterns
    for (const pattern of complexPatterns) {
        if (pattern.test(question)) {
            return 10;  // Complex question needs more context
        }
    }
    
    // Short, specific questions
    if (questionLength <= 8) {
        return 3;
    }
    
    return 5;  // Medium complexity (default)
}

/**
 * Creates a tool for answering questions using RAG over document chunks.
 * Retrieves relevant chunks and uses LLM to generate answers with citations.
 * @returns {Tool} LangChain tool instance
 */
function createAnswerQnAQuestionTool() {
    return tool(
        async ({ question, document_ids }, config) => {
            try {
                const projectName = config?.configurable?.project_name;
                const projectVersion = config?.configurable?.project_version;
                
                if (!projectName || !projectVersion) {
                    return JSON.stringify({
                        error: 'Project context not available. Unable to answer question.'
                    });
                }
                
                // If document_ids provided, verify project has access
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
                
                // Determine optimal chunk limit based on question complexity
                const chunkLimit = determineChunkLimit(question);
                
                console.log(`[Answer Q&A] Question complexity: retrieving ${chunkLimit} chunks`);
                console.log(`[Answer Q&A] Question: "${question}"`);
                
                // Generate query embedding
                const embeddingsModel = aiInterface.createEmbeddingsModel();
                const queryEmbedding = await embeddingsModel.embedQuery(question);
                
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
                        answer: 'I could not find any relevant information in the documents to answer this question.',
                        question: question,
                        sources: []
                    });
                }
                
                // Build RAG context from retrieved chunks
                // Results already have store_name, file_name from PostgreSQL
                const contextChunks = results.map((result, index) => {
                    const fileName = result.file_name || 'Unknown';
                    const pageInfo = result.page_number ? ` (page ${result.page_number})` : '';
                    return `[Source ${index + 1}: ${fileName}, chunk ${result.chunk_index}${pageInfo}]\n${result.chunk_text}`;
                });
                
                const context = contextChunks.join('\n\n---\n\n');
                
                // Construct RAG prompt
                const prompt = `You are a helpful assistant that answers questions based on document content.

Use the following document excerpts to answer the user's question. If the answer cannot be found in the provided context, say so clearly.

Document Context:
${context}

User Question: ${question}

Instructions:
1. Answer the question based ONLY on the information provided in the document excerpts above
2. Be specific and cite your sources using [Source N] notation
3. If the excerpts don't contain enough information to answer fully, acknowledge this
4. Keep your answer concise but complete
5. If multiple sources support the answer, cite all relevant sources

Answer:`;
                
                // Generate answer using LLM
                const llm = aiInterface.createLLMModel(0.0, 4000);
                const response = await llm.invoke(prompt);
                
                const answer = typeof response.content === 'string' 
                    ? response.content 
                    : response.content[0]?.text || 'Unable to generate answer';
                
                // Format sources for citation
                const sources = results.map((result, index) => ({
                    sourceNumber: index + 1,
                    documentId: `${result.store_name}/${result.file_name}`,
                    storeName: result.store_name,
                    fileName: result.file_name,
                    chunkIndex: result.chunk_index,
                    pageNumber: result.page_number,
                    similarity: result.similarity.toFixed(4)
                }));
                
                return JSON.stringify({
                    answer: answer,
                    question: question,
                    totalSources: sources.length,
                    sources: sources
                }, null, 2);
                
            } catch (error) {
                console.error('Error in answer_qna_question tool:', error);
                return JSON.stringify({
                    error: `Failed to answer question: ${error.message}`,
                    question: question
                });
            }
        },
        {
            name: 'answer_qna_question',
            description: `Answers questions by retrieving relevant document chunks and using AI to generate a comprehensive answer with source citations. This tool uses Retrieval-Augmented Generation (RAG) to provide accurate, grounded responses.

Use this tool when:
- User asks a direct question about document content
- User wants an AI-generated answer (not just raw chunks)
- User needs a synthesized response from multiple sources
- User asks "what does the document say about X?" or "explain Y from the documents"

Process:
1. Converts question to embedding
2. Retrieves most relevant chunks (3-10 based on question complexity)
3. Constructs RAG prompt with chunks as context
4. Generates answer using LLM
5. Returns answer with source citations

Parameters:
- question: The question to answer (required)
- document_ids: Optional array of specific document IDs to search within

Returns:
- AI-generated answer grounded in document content
- Source citations with file names and chunk indices
- Indication if information was insufficient

Note: This tool provides AI-generated answers with citations. If you just need to find raw passages, use search_qna_documents instead.`,
            schema: z.object({
                question: z.string().describe('The question to answer based on document content'),
                document_ids: z.array(z.string()).optional().describe('Optional: specific document IDs to search within. If omitted, searches all accessible documents.')
            })
        }
    );
}

module.exports = {
    createAnswerQnAQuestionTool
};
