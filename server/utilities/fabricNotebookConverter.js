/**
 * Fabric Notebook to Visual Flow Converter
 * Detects Fabric notebooks and converts them using LLM
 */

const fs = require('fs').promises;
const path = require('path');
const { createLLMModel } = require('../interfaces/AI_Interface');
const { buildFabricConversionPrompt } = require('../agent/prompts/fabric-to-visual-flow-prompt');

class FabricNotebookConverter {
    constructor() {
        // No need to pass bedrockInterface - we'll create LLM directly like pysparkToJson does
    }

    /**
     * Detect if a file is a Fabric notebook
     * @param {string} filePath - Path to the file or file content
     * @returns {Object} { isFabricNotebook: boolean, indicators: Array }
     */
    async detectFabricNotebook(filePathOrContent) {
        let content;
        
        // Check if input is file path or content
        if (filePathOrContent.includes('\n') || filePathOrContent.length > 500) {
            content = filePathOrContent;
        } else {
            try {
                content = await fs.readFile(filePathOrContent, 'utf-8');
            } catch (error) {
                return { 
                    isFabricNotebook: false, 
                    indicators: [],
                    error: `Failed to read file: ${error.message}` 
                };
            }
        }

        const indicators = [];
        let score = 0;

        // Check for Fabric-specific markers
        const patterns = {
            metadata: /# METADATA \*+/,
            meta: /# META \{/,
            cell: /# CELL \*+/,
            markdown: /# MARKDOWN \*+/,
            fabricSource: /# Fabric notebook source/,
            synapseKernel: /"synapse_pyspark"/,
            lakehouse: /lakehouse/i,
            utilsDeltaCrud: /_utils_delta_crud/,
            readDeltaTable: /read_delta_table_from_lakehouse/,
            createAtLakehouse: /create_at_lakehouse/,
            utilsClass: /_utils\s*=/,
            magicRun: /%run\s+/,
            perioddimMerger: /_utils_perioddim_merger/,
            deltaLog: /_utils_delta_log/
        };

        // Score each pattern
        for (const [key, pattern] of Object.entries(patterns)) {
            if (pattern.test(content)) {
                indicators.push(key);
                score += this._getPatternWeight(key);
            }
        }

        // Check for multiple occurrences of key patterns
        const metadataCount = (content.match(/# METADATA \*+/g) || []).length;
        const cellCount = (content.match(/# CELL \*+/g) || []).length;
        
        if (metadataCount > 3) {
            score += 2;
            indicators.push(`metadata_count_${metadataCount}`);
        }
        if (cellCount > 3) {
            score += 2;
            indicators.push(`cell_count_${cellCount}`);
        }

        // Determine if it's a Fabric notebook (threshold: 5 points)
        const isFabricNotebook = score >= 5;

        return {
            isFabricNotebook,
            indicators,
            score,
            confidence: this._calculateConfidence(score),
            details: {
                metadataBlocks: metadataCount,
                cellBlocks: cellCount,
                hasLakehouseOps: patterns.readDeltaTable.test(content) || patterns.createAtLakehouse.test(content),
                hasFabricUtils: patterns.utilsDeltaCrud.test(content)
            }
        };
    }

    /**
     * Get weight for each pattern
     */
    _getPatternWeight(patternKey) {
        const weights = {
            fabricSource: 3,
            synapseKernel: 3,
            metadata: 1,
            meta: 1,
            cell: 1,
            markdown: 0.5,
            lakehouse: 1,
            utilsDeltaCrud: 2,
            readDeltaTable: 2,
            createAtLakehouse: 2,
            utilsClass: 1.5,
            magicRun: 1,
            perioddimMerger: 1,
            deltaLog: 1
        };
        return weights[patternKey] || 0.5;
    }

    /**
     * Calculate confidence level
     */
    _calculateConfidence(score) {
        if (score >= 10) return 'high';
        if (score >= 7) return 'medium-high';
        if (score >= 5) return 'medium';
        if (score >= 3) return 'low-medium';
        return 'low';
    }

    /**
     * Convert Fabric notebook to Visual Flow format using LLM
     * @param {string} fabricNotebookContent - The Fabric notebook code
     * @param {Object} options - Conversion options
     * @returns {Object} { success: boolean, convertedCode: string, error?: string }
     */
    async convertToVisualFlow(fabricNotebookContent, options = {}) {
        try {
            // Build the conversion prompt
            const prompt = buildFabricConversionPrompt(fabricNotebookContent, options);

            // Create AI model instance (same as pysparkToJson pattern)
            const maxTokens = parseInt(process.env.AI_AGENT_MAX_TOKENS) || 8000;
            const llm = createLLMModel(0.3, maxTokens); // Lower temperature for deterministic conversion

            // Invoke Claude to convert the Fabric notebook
            console.log('Invoking Claude to convert Fabric notebook...');
            const response = await llm.invoke(prompt);
            
            console.log('Received response from Claude');
            
            // Extract converted code from response
            const convertedCode = this._extractCode(response.content || response);

            return {
                success: true,
                convertedCode,
                originalSize: fabricNotebookContent.length,
                convertedSize: convertedCode.length,
                timestamp: new Date().toISOString()
            };

        } catch (error) {
            console.error('Error converting Fabric notebook:', error);
            return {
                success: false,
                error: error.message,
                timestamp: new Date().toISOString()
            };
        }
    }

    /**
     * Extract code from LLM response (handles markdown code blocks)
     */
    _extractCode(llmResponse) {
        // Check if response is wrapped in code blocks
        const codeBlockRegex = /```(?:python)?\n([\s\S]*?)```/;
        const match = llmResponse.match(codeBlockRegex);
        
        if (match) {
            return match[1].trim();
        }
        
        // If no code blocks, return as is (might be plain code)
        return llmResponse.trim();
    }

    /**
     * Convert and save to file
     * @param {string} inputPath - Path to Fabric notebook
     * @param {string} outputPath - Path for converted file
     * @param {Object} options - Conversion options
     */
    async convertFile(inputPath, outputPath, options = {}) {
        try {
            // Detect if it's a Fabric notebook
            const detection = await this.detectFabricNotebook(inputPath);
            
            if (!detection.isFabricNotebook) {
                return {
                    success: false,
                    error: 'File does not appear to be a Fabric notebook',
                    detection
                };
            }

            // Read the file
            const content = await fs.readFile(inputPath, 'utf-8');

            // Convert
            const result = await this.convertToVisualFlow(content, options);

            if (!result.success) {
                return result;
            }

            // Save converted code
            await fs.writeFile(outputPath, result.convertedCode, 'utf-8');

            return {
                ...result,
                inputPath,
                outputPath,
                detection
            };

        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Batch convert multiple files
     * @param {Array} filePaths - Array of input file paths
     * @param {string} outputDir - Output directory
     * @param {Object} options - Conversion options
     */
    async convertBatch(filePaths, outputDir, options = {}) {
        const results = [];

        for (const filePath of filePaths) {
            const fileName = path.basename(filePath, '.py');
            const outputPath = path.join(outputDir, `${fileName}_converted.py`);

            const result = await this.convertFile(filePath, outputPath, options);
            results.push({
                inputFile: filePath,
                outputFile: outputPath,
                ...result
            });
        }

        return {
            total: filePaths.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            results
        };
    }
}

module.exports = FabricNotebookConverter;
