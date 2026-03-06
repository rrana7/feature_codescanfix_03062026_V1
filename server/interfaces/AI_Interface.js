// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * AI Platform Abstraction Layer
 * 
 * This module provides unified interfaces for LLM and embeddings models
 * across multiple AI platforms based on independent service configuration.
 * 
 * Supported LLM providers (via LLM_PROVIDER env variable):
 * - AWS_BEDROCK: Uses Bedrock (Claude via ChatBedrockConverse)
 * - AZURE_FOUNDRY: Uses Azure AI Foundry (Claude via Anthropic API)
 * - OLLAMA: Uses local Ollama instance
 * - WORKBENCH: Uses custom Workbench endpoint
 * 
 * Supported embeddings providers (via EMBEDDINGS_PROVIDER env variable):
 * - AWS_BEDROCK: Uses Bedrock (Cohere/Titan embeddings)
 * - AZURE_FOUNDRY: Uses Azure AI Foundry (Cohere embeddings via OpenAI API)
 * - OLLAMA: Uses local Ollama embeddings
 * - WORKBENCH: Uses custom Workbench embeddings endpoint
 * 
 * Configuration is set in createLocalEnvironment.js via:
 * - LLM_PROVIDER: Independent LLM provider selection
 * - EMBEDDINGS_PROVIDER: Independent embeddings provider selection
 * 
 * Content format handling:
 * - AWS Bedrock: Returns content as string
 * - Azure AI Foundry (Anthropic): Returns content as array of blocks (with streaming)
 * - Both formats are automatically normalized via contentToString helper
 */

const { BedrockEmbeddings } = require('@langchain/aws');
const { ChatBedrockConverse } = require('@langchain/aws');
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { Embeddings } = require('@langchain/core/embeddings');
const { OpenAIEmbeddings, AzureOpenAIEmbeddings } = require('@langchain/openai');
const { ChatAnthropic } = require('@langchain/anthropic');
const { ChatOllama } = require('@langchain/ollama');
const { OllamaEmbeddings } = require('@langchain/ollama');

// Load environment variables
require('dotenv').config();

// Key Vault for credential management
const KeyVault = require('../utilities/KeyVaultConnector');

/**
 * Creates an LLM model instance based on environment configuration
 * Supports Azure AI Foundry (Anthropic), Azure OpenAI, AWS Bedrock, Ollama, and Workbench model types
 * Uses LLM_PROVIDER to determine provider
 * @param {number} temperature - Temperature setting for the model (0-1), controls randomness
 * @param {number} maxTokens - Maximum tokens for model response
 * @returns {ChatAnthropic|AzureChatOpenAI|ChatBedrockConverse|ChatOllama} LLM model instance
 * @throws {Error} If model type is not supported or required configuration is missing
 */
function createLLMModel(temperature = 0, maxTokens = 5000, modelName = null) {
    // Get provider from LLM_PROVIDER, default to AWS_BEDROCK if not set
    const provider = (process.env.LLM_PROVIDER || 'AWS_BEDROCK').toUpperCase();
    
    // Map provider names to model types
    let modelType;
    switch (provider) {
        case 'AZURE_FOUNDRY':
            modelType = 'azure';
            break;
        case 'AWS_BEDROCK':
            modelType = 'bedrock';
            break;
        case 'OLLAMA':
            modelType = 'ollama';
            break;
        case 'WORKBENCH':
            modelType = 'workbench';
            break;
        default:
            modelType = 'bedrock';
    }
    
    // Use provided modelName or fall back to environment variable
    const effectiveModelName = modelName || process.env.AI_LLM_NAME;
    const region = process.env.REGION;
    const modelSecret = JSON.parse(process.env.AI_LLM_SECRET || '{}');

    if (!modelType || !effectiveModelName) {
        throw new Error('Model type and name must be configured in environment variables (LLM_PROVIDER, AI_LLM_NAME)');
    }

    console.log(`[AI LLM] Using ${provider} - Model: ${effectiveModelName}`);

    switch (modelType) {
        case 'azure':
            // Azure AI Foundry with Anthropic API format
            if (!modelSecret.apiKey || !modelSecret.baseURL) {
                throw new Error('Azure AI Foundry requires API key and base URL in model secret configuration');
            }

            return new ChatAnthropic({
                model: effectiveModelName,
                apiKey: modelSecret.apiKey,
                clientOptions: {
                    baseURL: `${modelSecret.baseURL}/anthropic`,
                    defaultHeaders: {
                        'anthropic-version': '2023-06-01'
                    }
                },
                temperature,
                maxTokens,
                streaming: true,
                verbose: false
            });

        case 'bedrock':
            return new ChatBedrockConverse({
                model: effectiveModelName,
                region: region || 'us-east-1',
                temperature,
                maxTokens: maxTokens
            });

        case 'ollama':
            const ollamaBaseUrl = modelSecret.baseUrl || '127.0.0.1:11434';
            const ollamaInputTokenLimit = modelSecret.inputTokenLimit || 4096;

            return new ChatOllama({
                model: effectiveModelName,
                baseUrl: ollamaBaseUrl,
                temperature,
                numPredict: maxTokens,
                num_ctx: ollamaInputTokenLimit  // Set input context length for Ollama models
            });
        
        case 'workbench':
            // Workbench using Anthropic-compatible API with KPMG APIM headers
            if (!modelSecret.apiKey || !modelSecret.baseURL) {
                throw new Error('Workbench requires API key and base URL in model secret configuration');
            }
            
            return new ChatAnthropic({
                model: effectiveModelName,
                apiKey: modelSecret.apiKey,
                clientOptions: {
                    baseURL: modelSecret.baseURL,
                    defaultHeaders: {
                        'Ocp-Apim-Subscription-Key': modelSecret.apiKey,
                        'x-kpmg-charge-code': modelSecret.chargeCode || '12345',
                        'x-kpmg-region-override': modelSecret.regionOverride || 'us'
                    }
                },
                temperature,
                maxTokens,
                streaming: true,
                verbose: false
            });

        default:
            throw new Error(`Unsupported model type: ${modelType}`);
    }
}

/**
 * Custom Cohere Embeddings class for Bedrock
 * Implements embeddings interface for AWS Bedrock Cohere models
 * Handles both document and query embedding with appropriate input types
 * Supports configurable output dimensions for Cohere Embed v4
 */
class CohereBedrockEmbeddings extends Embeddings {
    constructor({ region, model, outputDimension = 1024, overrideDefaultLength = false }) {
        super({});
        this.client = new BedrockRuntimeClient({ region });
        this.model = model;
        this.outputDimension = outputDimension;
        this.overrideDefaultLength = overrideDefaultLength;
    }

    async embedDocuments(texts) {
        // Cohere Bedrock API allows max 96 texts per request
        const BATCH_SIZE = 96;
        const allEmbeddings = [];

        for (let i = 0; i < texts.length; i += BATCH_SIZE) {
            const batch = texts.slice(i, i + BATCH_SIZE);
            const requestBody = {
                texts: batch,
                input_type: 'search_document',
                embedding_types: ['float'],
            };

            // Add output_dimension when override flag is set
            if (this.overrideDefaultLength) {
                requestBody.output_dimension = this.outputDimension;
            }

            const input = {
                modelId: this.model,
                contentType: 'application/json',
                accept: 'application/json',
                body: JSON.stringify(requestBody)
            };

            const command = new InvokeModelCommand(input);
            const response = await this.client.send(command);
            const responseBody = JSON.parse(new TextDecoder().decode(response.body));

            allEmbeddings.push(...responseBody.embeddings.float);
        }

        return allEmbeddings;
    }

    async embedQuery(text) {
        const requestBody = {
            texts: [text],
            input_type: 'search_query',
            embedding_types: ['float']
        };

        // Add output_dimension when override flag is set
        if (this.overrideDefaultLength) {
            requestBody.output_dimension = this.outputDimension;
        }

        const input = {
            modelId: this.model,
            contentType: 'application/json',
            accept: 'application/json',
            body: JSON.stringify(requestBody)
        };

        const command = new InvokeModelCommand(input);
        const response = await this.client.send(command);
        const responseBody = JSON.parse(new TextDecoder().decode(response.body));

        return responseBody.embeddings.float[0];
    }
}

/**
 * Creates an embeddings model instance based on environment configuration
 * Supports AWS Bedrock, Azure AI Foundry, Ollama, and Workbench embeddings
 * Uses EMBEDDINGS_PROVIDER to determine provider
 * - Bedrock Cohere models: Uses custom CohereBedrockEmbeddings class with output dimension support
 * - Bedrock Titan and other models: Uses standard BedrockEmbeddings
 * - Azure AI Foundry: Uses OpenAIEmbeddings with custom endpoint (Cohere embed-v4)
 * - Ollama models: Uses OllamaEmbeddings from LangChain
 * @returns {BedrockEmbeddings|CohereBedrockEmbeddings|OpenAIEmbeddings|OllamaEmbeddings} Embeddings model instance
 * @throws {Error} If model type is not supported or required configuration is missing
 */
function createEmbeddingsModel() {
    // Get provider from EMBEDDINGS_PROVIDER, default to AWS_BEDROCK if not set
    const provider = (process.env.EMBEDDINGS_PROVIDER || 'AWS_BEDROCK').toUpperCase();
    
    // Map provider names to model types
    let modelType;
    switch (provider) {
        case 'AZURE_FOUNDRY':
            modelType = 'azure';
            break;
        case 'AWS_BEDROCK':
            modelType = 'bedrock';
            break;
        case 'OLLAMA':
            modelType = 'ollama';
            break;
        case 'WORKBENCH':
            modelType = 'workbench';
            break;
        default:
            modelType = 'bedrock';
    }
    
    const modelName = process.env.AI_EMBED_MODEL_NAME;
    const region = process.env.REGION;
    const outputDimension = Number(process.env.AI_VECT_DB_LENGTH) || 1024;
    const overrideDefaultLength = process.env.AI_OVERRIDE_DEFAULT_VECT_DB_LENGTH?.toLowerCase() === 'yes';
    const modelSecret = JSON.parse(process.env.AI_EMBED_MODEL_SECRET || '{}');

    if (!modelType || !modelName) {
        throw new Error('Embedding model type and name must be configured in environment variables (EMBEDDINGS_PROVIDER, AI_EMBED_MODEL_NAME)');
    }

    console.log(`[AI Embeddings] Using ${provider} - Model: ${modelName}`);

    switch (modelType) {
        case 'azure':
            // Azure AI Foundry with OpenAI-compatible API format (Cohere embed-v4)
            if (!modelSecret.apiKey || !modelSecret.baseURL) {
                throw new Error('Azure AI Foundry embeddings require API key and base URL in AI_EMBED_MODEL_SECRET');
            }
            
            return new OpenAIEmbeddings({
                modelName: modelName,
                openAIApiKey: modelSecret.apiKey,
                dimensions: outputDimension,  // Set dimensions for Cohere embed-v4
                configuration: {
                    baseURL: modelSecret.baseURL
                }
            });

        case 'bedrock': {
            // Detect model provider and configure accordingly
            const isCohere = modelName.toLowerCase().includes('cohere');

            if (isCohere) {
                // Use custom Cohere embeddings class with output dimension support
                return new CohereBedrockEmbeddings({
                    region: region || 'us-east-1',
                    model: modelName,
                    outputDimension: outputDimension,
                    overrideDefaultLength: overrideDefaultLength
                });
            } else {
                // Titan and other models use standard BedrockEmbeddings
                return new BedrockEmbeddings({
                    region: region || 'us-east-1',
                    model: modelName
                });
            }
        }
        case 'ollama': {
            const ollamaBaseUrl = modelSecret.baseUrl || 'http://127.0.0.1:11434';

            return new OllamaEmbeddings({
                model: modelName,
                baseUrl: ollamaBaseUrl
            });
        }
        case 'workbench': {
            // Workbench using Azure OpenAI embeddings API with KPMG APIM headers
            if (!modelSecret.apiKey || !modelSecret.baseURL) {
                throw new Error('Workbench embeddings require API key and base URL in AI_EMBED_MODEL_SECRET');
            }
            
            // Construct Azure OpenAI compatible endpoint
            const azureEndpoint = `${modelSecret.baseURL}/openai/deployments/${modelName}`;
            
            return new OpenAIEmbeddings({
                modelName: modelName,
                openAIApiKey: modelSecret.apiKey,
                dimensions: outputDimension,
                configuration: {
                    baseURL: azureEndpoint,
                    defaultQuery: {
                        'api-version': '2024-06-01'
                    },
                    defaultHeaders: {
                        'Ocp-Apim-Subscription-Key': modelSecret.apiKey,
                        'x-kpmg-charge-code': modelSecret.chargeCode || '12345',
                        'x-kpmg-region-override': modelSecret.regionOverride || 'us'
                    }
                }
            });
        }
        default:
            throw new Error(`Unsupported embedding model type: ${modelType}`);
    }
}

/**
 * Initialize AI secrets from Key Vault if configured
 * For Azure deployments: Fetches Workbench API keys from Key Vault
 * For AWS/Local deployments: Uses API keys directly from environment variables
 */
async function initializeSecrets() {
    const llmProvider = (process.env.LLM_PROVIDER || '').toUpperCase();
    const embeddingsProvider = (process.env.EMBEDDINGS_PROVIDER || '').toUpperCase();
    
    if (llmProvider !== 'WORKBENCH' && embeddingsProvider !== 'WORKBENCH') {
        return;
    }

    // If Key Vault is not configured, API keys are already in environment variables
    if (!KeyVault.isConfigured()) {
        console.log('[AI] Using Workbench API key from environment variables');
        return;
    }

    // Key Vault is configured - fetch API key from Key Vault
    try {
        console.log('[AI] Fetching Workbench API key from Key Vault...');
        const apiKey = await KeyVault.getSecret('workbench-api-key');
        
        if (llmProvider === 'WORKBENCH' && process.env.AI_LLM_SECRET) {
            const llmSecret = JSON.parse(process.env.AI_LLM_SECRET);
            llmSecret.apiKey = apiKey;
            process.env.AI_LLM_SECRET = JSON.stringify(llmSecret);
        }
        
        if (embeddingsProvider === 'WORKBENCH' && process.env.AI_EMBED_MODEL_SECRET) {
            const embedSecret = JSON.parse(process.env.AI_EMBED_MODEL_SECRET);
            embedSecret.apiKey = apiKey;
            process.env.AI_EMBED_MODEL_SECRET = JSON.stringify(embedSecret);
        }
        
        console.log('[AI] Workbench API key loaded from Key Vault');
    } catch (error) {
        console.error('[AI] Failed to retrieve API key from Key Vault:', error.message);
        console.log('[AI] Falling back to API key from environment variables');
    }
}

module.exports = {
    createLLMModel,
    createEmbeddingsModel,
    initializeSecrets
};
