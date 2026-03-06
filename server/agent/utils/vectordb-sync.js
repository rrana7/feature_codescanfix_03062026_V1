// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Load environment variables
require('dotenv').config();

// Import interfaces
const aiInterface = require('../../interfaces/AI_Interface');
const pgInterface = require('../../interfaces/PostgreSQL_Interface_VectorDB');

/**
 * Generate multiple description types for a data flow using LLM.
 * Creates business, technical, and functional descriptions for multi-aspect indexing.
 * @param {Object} dataFlow - Data flow object containing name and description
 * @param {Object} flowData - Parsed flow configuration data
 * @param {string} descriptionType - Type of description to generate (business, technical, functional)
 * @returns {Promise<string>} Generated description text
 * @throws {Error} If LLM invocation fails
 */
async function generateDescription(dataFlow, flowData, descriptionType = 'business') {
    console.log(`    Generating ${descriptionType} description for: ${dataFlow.name}`);
    
    // Create LLM instance with temperature
    const llm = aiInterface.createLLMModel(0.0, 64000);
    
    // Define prompts for each description type
    const prompts = {
        business: `CRITICAL CONSTRAINT: Your response MUST BE 150-200 words and UNDER 1700 characters maximum.

            You are writing a business-focused description for this data flow.

            Data Flow Name: ${dataFlow.name}
            Original Description: ${dataFlow.description || 'N/A'}

            Flow Configuration:
            ${JSON.stringify(flowData, null, 2)}

            Write a single continuous paragraph (150-200 words) that explains the business purpose and outcomes of this data flow. Focus on what business problem it solves, its purpose (such as KYC compliance, customer onboarding, eligibility verification), what business outcomes it produces, and who would use this information. Use business-friendly language without technical jargon.

            IMPORTANT: 
            - Write ONLY the description paragraph
            - Do NOT include any headers, labels, or line breaks
            - Start directly with the description text
            - Target 150-200 words, UNDER 1700 characters maximum

            Description:`,

        technical: `CRITICAL CONSTRAINT: Your response MUST BE 150-200 words and UNDER 1700 characters maximum.

            You are writing a technical description for this data flow.

            Data Flow Name: ${dataFlow.name}
            Original Description: ${dataFlow.description || 'N/A'}

            Flow Configuration:
            ${JSON.stringify(flowData, null, 2)}

            Write a single continuous paragraph (150-200 words) that explains how this data flow works technically. Include specific file or table names it reads from, the transformations it performs (such as joins, filters, aggregations, lookups), specific field names used (like customer_id, credit_score, annual_income), the output file or table name, and what technologies or operations are involved. Use technical terminology and be specific about implementation details.

            IMPORTANT:
            - Write ONLY the description paragraph
            - Do NOT include any headers, labels, or line breaks
            - Start directly with the description text
            - Target 150-200 words, UNDER 1700 characters maximum

            Description:`,

        functional: `CRITICAL CONSTRAINT: Your response MUST BE 150-200 words and UNDER 1700 characters maximum.

            You are writing a functional description for this data flow.

            Data Flow Name: ${dataFlow.name}
            Original Description: ${dataFlow.description || 'N/A'}

            Flow Configuration:
            ${JSON.stringify(flowData, null, 2)}

            Write a single continuous paragraph (150-200 words) that describes the sequential process of this data flow. Explain what data is loaded first, what operations happen in sequence, what validations or checks are performed, and what the final output is. Write as a flowing narrative using action verbs like reads, joins, filters, validates, transforms, and outputs. Focus on the logical sequence of operations.

            IMPORTANT:
            - Write ONLY the description paragraph
            - Do NOT include any headers, labels, or line breaks
            - Start directly with the description text
            - Target 150-200 words, UNDER 1700 characters maximum

            Description:`
    };
    
    const basePrompt = prompts[descriptionType] || prompts.business;
    const maxAttempts = 5;
    let description = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            let prompt;
            
            if (attempt === 1 || !description) {
                // First attempt: use base prompt
                prompt = basePrompt;

            } else {
                // Retry attempts: compress the previous response
                const overage = description.length - 1700;
                prompt = `The following description is ${description.length} characters long, which is ${overage} characters over the 1700 character limit.

                    Please rewrite it to be more concise while preserving ALL key information. Your goal is to reduce it to 150-200 words and under 1700 characters by:
                    - Using more compact phrasing
                    - Removing redundant words
                    - Combining related points
                    - Keeping all technical details, names, and numbers

                    Do NOT remove any important information. Just make the writing more efficient.
                    
                    IMPORTANT: Write ONLY the compressed description paragraph. Do NOT include character counts, headers, labels, or any other metadata.

                    Original description to compress:
                    ${description}

                    Compressed description:`;
            }

            const response = await llm.invoke(prompt);
            description = response.content.trim();
            
            // Remove any headers, labels, or metadata that might have been added
            description = description.replace(/^(Business Description:|Technical Description:|Functional Description:|Description:|Compressed description:)\s*/i, '');
            
            // Remove character count annotations
            description = description.replace(/\*\*Character count:.*?\*\*/gi, '');
            description = description.replace(/\(Character count:.*?\)/gi, '');
            description = description.replace(/Character count:.*?(\n|$)/gi, '');
            
            // Clean up any extra whitespace
            description = description.trim();
            
            // Check if within limit
            if (description.length <= 1800) {
                console.log(`    ✓ Generated ${descriptionType} description (${description.length} chars${attempt > 1 ? `, attempt ${attempt}` : ''})`);
                return description;
            }
            
            // Too long - log and retry
            console.log(`    ⚠ Description too long (${description.length} chars), attempt ${attempt}/${maxAttempts}`);
            
            // If this was the last attempt, truncate
            if (attempt === maxAttempts) {
                description = description.substring(0, 1797) + '...';
                console.log(`    ⚠ Final attempt exceeded limit, truncated to 1800 chars`);
                return description;
            }

        } catch (error) {
            console.error(`    ✗ Error generating ${descriptionType} description (attempt ${attempt}):`, error.message);
            if (attempt === maxAttempts) {
                throw error;
            }
            console.log(`    Retrying...`);
        }
    }
}

/**
 * Create embedding vector for the generated description.
 * Uses the configured embeddings model to generate a vector representation.
 * Truncates text if needed based on model limits.
 * @param {string} text - Text to embed
 * @param {string} modelName - Embedding model name for truncation limits
 * @returns {Promise<number[]>} Embedding vector array
 * @throws {Error} If embedding generation fails
 */
async function createEmbedding(text, modelName) {
    // Model-specific character limits (conservative estimates)
    const MODEL_LIMITS = {
        'cohere': 1800,  // ~512 tokens
        'titan': 30000,  // ~8192 tokens
        'embeddinggemma': 8000, // ~2048 tokens
        'nomic-embed-text': 8000 // ~2048 tokens
    };
    
    // Determine max length based on model
    let maxLength = 30000; // Default to large
    for (const [key, limit] of Object.entries(MODEL_LIMITS)) {
        if (modelName.toLowerCase().includes(key)) {
            maxLength = limit;
            break;
        }
    }
    
    // Truncate if needed
    const truncatedText = text.length > maxLength 
        ? text.substring(0, maxLength) + '...' 
        : text;
    
    if (text.length > maxLength) {
        console.log(`    ⚠ Truncated description from ${text.length} to ${truncatedText.length} chars`);
    }
    
    console.log(`    Creating embedding for text (${truncatedText.length} chars)`);
    
    // Create embeddings model instance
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
 * Synchronize data flow embeddings to vector database.
 * Generates descriptions, creates embeddings, and stores them.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {Object} dataFlow - Data flow object with name, description, and data.flow
 * @returns {Promise<boolean>} True if successful, false otherwise
 */
async function syncDataFlowToVectorDB(projectName, projectVersion, dataFlow) {
    console.log(`\nSyncing data flow to Vector DB: ${dataFlow.name}`);
    
    let vectorDBClient = null;
    
    try {
        // Parse the data.flow JSON string if needed
        let flowData;
        if (dataFlow.data && dataFlow.data.flow) {
            if (typeof dataFlow.data.flow === 'string') {
                flowData = JSON.parse(dataFlow.data.flow);
            } else {
                flowData = dataFlow.data.flow;
            }
            console.log(`    ✓ Parsed flow data`);
        } else {
            console.log(`    ⚠ No flow data found, skipping...`);
            return false;
        }
        
        // Initialize vector database connection
        vectorDBClient = await pgInterface.initializeVectorDB();
        
        // Define description types to generate
        const descriptionTypes = ['Business', 'Technical', 'Functional'];
        const modelName = process.env.AI_EMBED_MODEL_NAME;
        
        // Generate and store each description type
        for (const descType of descriptionTypes) {
            console.log(`\n  --- Processing ${descType} description ---`);
            
            // Generate description using LLM
            const generatedDescription = await generateDescription(dataFlow, flowData, descType.toLowerCase());
            
            // Create embedding for the description
            const embedding = await createEmbedding(generatedDescription, modelName);
            
            // Store embedding in vector database with description type
            await pgInterface.storeDataFlowEmbedding(
                vectorDBClient,
                projectName,
                projectVersion,
                dataFlow.name,
                embedding,
                descType,
                generatedDescription
            );
        }
        
        console.log(`\n✓ Successfully synced ${dataFlow.name} to Vector DB`);
        return true;
        
    } catch (error) {
        console.error(`\n✗ Failed to sync ${dataFlow.name} to Vector DB:`, error.message);
        return false;
        
    } finally {
        // Clean up database connection
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

/**
 * Remove data flow embeddings from vector database.
 * Deletes all embedding records for the specified data flow.
 * @param {string} projectName - Name of the project
 * @param {string} projectVersion - Version of the project
 * @param {string} dataFlowName - Name of the data flow
 * @returns {Promise<boolean>} True if successful, false otherwise
 */
async function removeDataFlowFromVectorDB(projectName, projectVersion, dataFlowName) {
    console.log(`\nRemoving data flow from Vector DB: ${dataFlowName}`);
    
    let vectorDBClient = null;
    
    try {
        // Initialize vector database connection
        vectorDBClient = await pgInterface.initializeVectorDB();
        
        // Delete embeddings from vector database
        const deletedCount = await pgInterface.deleteDataFlowEmbeddings(
            vectorDBClient,
            projectName,
            projectVersion,
            dataFlowName
        );
        
        console.log(`✓ Removed ${deletedCount} embedding(s) for ${dataFlowName} from Vector DB`);
        return true;
        
    } catch (error) {
        console.error(`✗ Failed to remove ${dataFlowName} from Vector DB:`, error.message);
        return false;
        
    } finally {
        // Clean up database connection
        if (vectorDBClient) {
            await pgInterface.closeConnection(vectorDBClient);
        }
    }
}

module.exports = {
    syncDataFlowToVectorDB,
    removeDataFlowFromVectorDB,
    generateDescription,
    createEmbedding
};
