// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

const path = require('path');
const { createLLMModel } = require('../interfaces/AI_Interface.js');
const { simple2vueflow } = require('./simpleToVueFlow.js');
const { buildPySparkParsingPrompt } = require('../agent/prompts/pyspark-to-json-prompt.js');

// Load node type definitions
const nodeDefaultProperties = require(path.join(__dirname, '../data/nodeDefaultProperties.json'));
const nodeTypeMapper = require(path.join(__dirname, '../data/nodeTypeMapper.json'));

/**
 * Converts PySpark code to Vue Flow compatible JSON format using AI.
 * Uses Claude Sonnet via AWS Bedrock to intelligently parse PySpark code
 * and map it to the system's node structure.
 * 
 * @param {string} pysparkCode - The PySpark code to parse
 * @returns {Promise<Object>} Vue Flow compatible JSON object
 */
async function pyspark2json(pysparkCode) {
    try {
        // Extract flow metadata if present
        const metadata = extractFlowMetadata(pysparkCode);
        
        // Create AI model instance (Claude Sonnet via Bedrock)
        const maxTokens = parseInt(process.env.AI_AGENT_MAX_TOKENS) || 64000;
        const llm = createLLMModel(0.0, maxTokens);

        // Build the AI prompt with system context
        const prompt = buildPySparkParsingPrompt(pysparkCode);

        // Invoke Claude to parse the PySpark code
        console.log('Invoking Claude Sonnet to parse PySpark code...');
        const response = await llm.invoke(prompt);
        
        console.log('Received response from Claude');
        console.log('Response type:', typeof response.content);
        
        // Extract JSON from response
        const jsonContent = extractJSON(response.content);
        console.log('Extracted JSON length:', jsonContent.length);
        console.log('First 500 chars:', jsonContent.substring(0, 500));
        
        const simpleJson = JSON.parse(jsonContent);

        // Convert simple JSON to Vue Flow format
        const vueFlowData = simple2vueflow(simpleJson);

        // If metadata was found, use it to restore node IDs and edges
        if (metadata) {
            console.log('Found flow metadata, restoring original node IDs and edges...');
            applyFlowMetadata(vueFlowData, metadata);
        }

        console.log(`Successfully parsed PySpark code into ${vueFlowData.flow.nodes.length} nodes and ${vueFlowData.flow.edges.length} edges`);
        
        return vueFlowData;

    } catch (error) {
        console.error('Error parsing PySpark code:', error);
        console.error('Error stack:', error.stack);
        if (error.response) {
            console.error('AI Response error:', error.response);
        }
        throw new Error(`Failed to parse PySpark code: ${error.message}`);
    }
}

/**
 * Extracts JSON content from Claude's response
 * Handles cases where Claude wraps JSON in markdown code blocks
 * @param {string} content - Response content from Claude
 * @returns {string} Extracted JSON string
 */
function extractJSON(content) {
    // Remove markdown code blocks if present
    let jsonStr = content.trim();
    
    if (jsonStr.startsWith('```json')) {
        jsonStr = jsonStr.replace(/^```json\n/, '').replace(/\n```$/, '');
    } else if (jsonStr.startsWith('```')) {
        jsonStr = jsonStr.replace(/^```\n/, '').replace(/\n```$/, '');
    }
    
    return jsonStr.trim();
}

/**
 * Extracts flow metadata (node mapping and edges) from PySpark code comments
 * @param {string} pysparkCode - The PySpark code with embedded metadata
 * @returns {Object|null} Metadata object with nodeMapping and edges, or null if not found
 */
function extractFlowMetadata(pysparkCode) {
    try {
        // Look for NODE_MAPPING and EDGES comments
        const nodeMappingMatch = pysparkCode.match(/# NODE_MAPPING: (.+)/);
        const edgesMatch = pysparkCode.match(/# EDGES: (.+)/);
        
        if (nodeMappingMatch && edgesMatch) {
            const nodeMapping = JSON.parse(nodeMappingMatch[1]);
            const edges = JSON.parse(edgesMatch[1]);
            
            console.log('Extracted metadata:', { nodeMapping, edgesCount: edges.length });
            return { nodeMapping, edges };
        }
        
        return null;
    } catch (error) {
        console.warn('Failed to extract flow metadata:', error.message);
        return null;
    }
}

/**
 * Applies extracted metadata to restore original node IDs and edges
 * @param {Object} vueFlowData - The vue flow data object from AI parsing
 * @param {Object} metadata - The extracted metadata
 */
function applyFlowMetadata(vueFlowData, metadata) {
    const { nodeMapping, edges } = metadata;
    
    // Create alias to new node ID mapping
    const aliasToNewId = {};
    vueFlowData.flow.nodes.forEach(node => {
        if (node.data.props.alias) {
            aliasToNewId[node.data.props.alias] = node.id;
        }
    });
    
    // Update node IDs to match original IDs
    vueFlowData.flow.nodes.forEach(node => {
        const alias = node.data.props.alias;
        if (alias && nodeMapping[alias]) {
            node.id = nodeMapping[alias].id;
            aliasToNewId[alias] = nodeMapping[alias].id;
        }
    });
    
    // Replace edges with original edges
    vueFlowData.flow.edges = edges;
    
    console.log(`Restored ${vueFlowData.flow.nodes.length} node IDs and ${edges.length} edges from metadata`);
}

module.exports = {
    pyspark2json
};
