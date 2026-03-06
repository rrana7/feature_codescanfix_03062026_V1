// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const fs = require('fs');
const { createLLMModel } = require('../interfaces/AI_Interface.js');
const { simple2vueflow } = require('./simpleToVueFlow.js');
const { buildAlteryxParsingPrompt } = require('../agent/prompts/alteryx-to-json-prompt.js');
const progressTracker = require('./progressTracker.js');

// Load validation configuration
const nodeTypeMapper = require('../data/nodeTypeMapper.json');
const nodeDefaultProperties = require('../data/nodeDefaultProperties.json');
// Use build location if exists (container), otherwise use src location (dev)
const allowableFileTypesInput = fs.existsSync(path.join(__dirname, '../data/allowableFileTypesInput.json')) 
    ? require('../data/allowableFileTypesInput.json') 
    : require('../../src/data/allowableFileTypesInput.json');
const allowableFileTypesOutput = fs.existsSync(path.join(__dirname, '../data/allowableFileTypesOutput.json')) 
    ? require('../data/allowableFileTypesOutput.json') 
    : require('../../src/data/allowableFileTypesOutput.json');

/**
 * Converts Alteryx workflow XML to Vue Flow compatible JSON format using AI.
 * Uses Claude Sonnet via AWS Bedrock to intelligently parse Alteryx workflows
 * and map them to the system's node structure.
 * 
 * @param {string|Buffer} alteryxXml - The Alteryx workflow XML content
 * @param {Object} envVars - Environment variables for the workflow (optional)
 * @param {string} sessionId - Optional session ID for progress tracking via SSE
 * @returns {Promise<Object>} Vue Flow compatible JSON object
 */
async function alteryx2json(alteryxXml, envVars = {}, sessionId = null) {
    try {
        // Convert Buffer to string if needed
        const xmlContent = Buffer.isBuffer(alteryxXml) ? alteryxXml.toString('utf8') : alteryxXml;
        
        if (sessionId) {
            progressTracker.sendProgress(sessionId, 'Optimizing Alteryx XML...', 25);
        }
        
        // Strip verbose metadata to reduce token count
        const optimizedXml = stripVerboseMetadata(xmlContent);
        console.log(`Original XML size: ${xmlContent.length} chars, Optimized: ${optimizedXml.length} chars`);
        
        // Estimate token count (rough: 1 token ≈ 3.5 characters)
        const promptInstructionsTokens = 8000; // Approximate prompt size
        const xmlTokens = Math.ceil(optimizedXml.length / 3.5);
        const totalEstimatedTokens = promptInstructionsTokens + xmlTokens;
        
        console.log(`Estimated tokens: ${totalEstimatedTokens} (${xmlTokens} from XML + ${promptInstructionsTokens} from prompt)`);
        
        if (sessionId) {
            progressTracker.sendProgress(sessionId, 'Preparing AI parsing...', 30, { 
                estimatedTokens: totalEstimatedTokens,
                xmlSize: xmlContent.length,
                optimizedSize: optimizedXml.length
            });
        }
        
        // If too large, use chunking strategy
        const MAX_TOKENS = 190000; // Leave buffer below 200k limit
        if (totalEstimatedTokens > MAX_TOKENS) {
            console.log(`⚠️ File too large (${totalEstimatedTokens} tokens), using chunking strategy...`);
            if (sessionId) {
                progressTracker.sendProgress(sessionId, 'File is large, using chunking strategy...', 35);
            }
            return await parseAlteryxInChunks(optimizedXml, envVars, sessionId);
        }
        
        // Small enough - parse normally
        return await parseAlteryxNormally(optimizedXml, envVars, sessionId);

    } catch (error) {
        console.error('Error parsing Alteryx workflow:', error);
        console.error('Error stack:', error.stack);
        if (error.response) {
            console.error('AI Response error:', error.response);
        }
        throw new Error(`Failed to parse Alteryx workflow: ${error.message}`);
    }
}

/**
 * Parse small/medium Alteryx files normally (single AI call)
 */
async function parseAlteryxNormally(optimizedXml, envVars, sessionId = null) {
    // Create AI model instance (Claude Sonnet via Bedrock)
    const maxTokens = parseInt(process.env.AI_AGENT_MAX_TOKENS) || 64000;
    const llm = createLLMModel(0.0, maxTokens);

    // Build the AI prompt with Alteryx workflow
    console.log('Building Alteryx parsing prompt...');
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Building Alteryx parsing prompt...', 40);
    }
    const prompt = buildAlteryxParsingPrompt(optimizedXml);

    // Invoke Claude to parse the Alteryx workflow
    console.log('Invoking Claude Sonnet to parse Alteryx workflow...');
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Invoking Claude Sonnet to parse workflow...', 45);
    }
    const response = await llm.invoke(prompt);
    
    console.log('Received response from Claude');
    console.log('Response type:', typeof response.content);
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Received response from Claude', 70);
    }
    
    // Extract JSON from response
    const jsonContent = extractJSON(response.content);
    console.log('Extracted JSON length:', jsonContent.length);
    console.log('First 500 chars:', jsonContent.substring(0, 500));
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Parsing AI response...', 75);
    }
    
    const simpleJson = JSON.parse(jsonContent);

    // Validate the generated JSON against system configuration
    console.log('Validating generated JSON against node definitions...');
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Validating generated JSON...', 80);
    }
    const validationResult = validateGeneratedJson(simpleJson);
    
    if (!validationResult.valid) {
        console.error('Validation errors found:', validationResult.errors);
        console.warn('Validation warnings:', validationResult.warnings);
        
        // Auto-fix certain issues if possible
        if (validationResult.autoFixed.length > 0) {
            console.log('Auto-fixed issues:', validationResult.autoFixed);
        }
        
        // If there are critical errors, throw
        if (validationResult.errors.length > 0) {
            throw new Error(`Generated JSON validation failed:\n${validationResult.errors.join('\n')}`);
        }
    } else {
        console.log('✓ Validation passed successfully');
        if (validationResult.warnings.length > 0) {
            console.warn('Validation warnings:', validationResult.warnings);
        }
    }

    // Auto-select Transform columns (safety check for Alteryx conversions)
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Validating Transform columns...', 83);
    }
    ensureTransformColumnsSelected(simpleJson);

    // Convert simple JSON to Vue Flow format
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Converting to Vue Flow format...', 85);
    }
    const vueFlowData = simple2vueflow(simpleJson);

    console.log(`Successfully parsed Alteryx workflow into ${vueFlowData.flow.nodes.length} nodes and ${vueFlowData.flow.edges.length} edges`);
    
    return vueFlowData;
}

/**
 * Parse large Alteryx files using chunking strategy
 */
async function parseAlteryxInChunks(optimizedXml, envVars, sessionId = null) {
    console.log('🔄 Starting chunked parsing for large workflow...');
    if (sessionId) {
        progressTracker.sendProgress(sessionId, 'Starting chunked parsing...', 40);
    }
    
    // Extract nodes and connections sections
    const nodesMatch = optimizedXml.match(/<Nodes>([\s\S]*?)<\/Nodes>/);
    const connectionsMatch = optimizedXml.match(/<Connections>([\s\S]*?)<\/Connections>/);
    
    if (!nodesMatch) {
        throw new Error('Could not extract <Nodes> section from Alteryx XML');
    }
    
    const nodesSection = nodesMatch[1];
    const connectionsSection = connectionsMatch ? connectionsMatch[0] : '<Connections />';
    
    // Extract XML header (everything before <Nodes>)
    const headerMatch = optimizedXml.match(/([\s\S]*?)<Nodes>/);
    const xmlHeader = headerMatch ? headerMatch[1] : '<?xml version="1.0"?>\n<AlteryxDocument>';
    
    // Split nodes into individual node elements
    const nodeRegex = /<Node ToolID="[^"]*">[\s\S]*?<\/Node>/g;
    const nodes = nodesSection.match(nodeRegex) || [];
    
    console.log(`Found ${nodes.length} nodes to process`);
    
    // Calculate chunk size (aim for ~150k tokens per chunk with buffer)
    const CHUNK_TARGET_TOKENS = 150000;
    const CHARS_PER_TOKEN = 3.5;
    const targetCharsPerChunk = CHUNK_TARGET_TOKENS * CHARS_PER_TOKEN;
    
    const chunks = [];
    let currentChunk = [];
    let currentChunkSize = 0;
    
    for (const node of nodes) {
        const nodeSize = node.length;
        
        if (currentChunkSize + nodeSize > targetCharsPerChunk && currentChunk.length > 0) {
            // Start new chunk
            chunks.push(currentChunk);
            currentChunk = [node];
            currentChunkSize = nodeSize;
        } else {
            currentChunk.push(node);
            currentChunkSize += nodeSize;
        }
    }
    
    if (currentChunk.length > 0) {
        chunks.push(currentChunk);
    }
    
    console.log(`Split into ${chunks.length} chunks`);
    
    // Parse each chunk
    const allNodes = [];
    const allEdges = [];
    let nodeIdCounter = 1;
    const usedAliases = new Set(); // Track all aliases to prevent duplicates
    
    for (let i = 0; i < chunks.length; i++) {
        console.log(`\n📦 Processing chunk ${i + 1}/${chunks.length} (${chunks[i].length} nodes)...`);
        
        // Build mini-XML for this chunk
        const chunkNodesXml = chunks[i].join('\n');
        const chunkXml = `${xmlHeader}<Nodes>${chunkNodesXml}</Nodes>${connectionsSection}</AlteryxDocument>`;
        
        // Parse this chunk
        const maxTokens = parseInt(process.env.AI_AGENT_MAX_TOKENS) || 64000;
        const llm = createLLMModel(0.0, maxTokens);
        const prompt = buildAlteryxParsingPrompt(chunkXml);
        
        console.log(`Chunk ${i + 1} size: ${chunkXml.length} chars (~${Math.ceil(chunkXml.length / 3.5)} tokens)`);
        
        const response = await llm.invoke(prompt);
        const jsonContent = extractJSON(response.content);
        const chunkJson = JSON.parse(jsonContent);
        
        // Map old IDs (from this chunk's AI response) to new global IDs
        const chunkIdMapping = new Map();
        
        // Renumber node IDs to avoid conflicts between chunks
        for (const node of chunkJson.nodes || []) {
            const oldId = node.id;
            const newId = `dndnode_${nodeIdCounter++}`;
            
            // Track mapping for edge updates
            chunkIdMapping.set(oldId, newId);
            
            // Update node ID
            node.id = newId;
            
            // Ensure unique alias across all chunks
            if (node.props && node.props.alias) {
                let baseAlias = node.props.alias;
                let uniqueAlias = baseAlias;
                let counter = 1;
                
                // If alias already exists, append number until unique
                while (usedAliases.has(uniqueAlias)) {
                    uniqueAlias = `${baseAlias}_${counter}`;
                    counter++;
                }
                
                if (uniqueAlias !== baseAlias) {
                    console.log(`  ⚠️ Renamed duplicate alias: "${baseAlias}" → "${uniqueAlias}"`);
                }
                
                node.props.alias = uniqueAlias;
                usedAliases.add(uniqueAlias);
            }
            
            allNodes.push(node);
        }
        
        // Update edges with renumbered node IDs
        if (chunkJson.edges) {
            for (const edge of chunkJson.edges) {
                // Update source and target to new IDs
                if (chunkIdMapping.has(edge.source)) {
                    edge.source = chunkIdMapping.get(edge.source);
                }
                if (chunkIdMapping.has(edge.target)) {
                    edge.target = chunkIdMapping.get(edge.target);
                }
                
                allEdges.push(edge);
            }
        }
        
        console.log(`✓ Chunk ${i + 1} complete: ${chunkJson.nodes?.length || 0} nodes, ${chunkJson.edges?.length || 0} edges (IDs renumbered)`);
    }
    
    // Deduplicate edges
    const uniqueEdges = [];
    const edgeSet = new Set();
    
    for (const edge of allEdges) {
        const edgeKey = `${edge.source}->${edge.target}`;
        if (!edgeSet.has(edgeKey)) {
            edgeSet.add(edgeKey);
            uniqueEdges.push(edge);
        }
    }
    
    console.log(`\n✅ Chunked parsing complete: ${allNodes.length} total nodes, ${uniqueEdges.length} unique edges`);
    
    const mergedJson = {
        nodes: allNodes,
        edges: uniqueEdges
    };
    
    // Validate merged result
    console.log('Validating merged JSON...');
    const validationResult = validateGeneratedJson(mergedJson);
    
    if (!validationResult.valid && validationResult.errors.length > 0) {
        console.warn('Validation warnings in merged result:', validationResult.errors);
    }
    
    // Convert to Vue Flow format
    const vueFlowData = simple2vueflow(mergedJson);
    
    console.log(`🎉 Successfully parsed large Alteryx workflow: ${vueFlowData.flow.nodes.length} nodes, ${vueFlowData.flow.edges.length} edges`);
    
    return vueFlowData;
}

/**
 * Strips verbose metadata from Alteryx XML to reduce token count
 * Removes RecordInfo sections which can be hundreds of lines with field definitions
 * @param {string} xmlContent - Original Alteryx XML
 * @returns {string} Optimized XML with metadata removed
 */
function stripVerboseMetadata(xmlContent) {
    let optimized = xmlContent;
    
    // Simplify MetaInfo/RecordInfo sections - keep field names but remove verbose attributes
    // This preserves data needed for dataModelAttributes while reducing token count
    optimized = optimized.replace(/<Field\s+name="([^"]+)"[^>]*\/>/g, '<Field name="$1" />');
    optimized = optimized.replace(/<Field\s+name="([^"]+)"[^>]*><\/Field>/g, '<Field name="$1" />');
    
    // Remove Annotation sections (just UI descriptions, not needed for logic)
    optimized = optimized.replace(/<Annotation[^>]*>[\s\S]*?<\/Annotation>/g, '');
    
    // Remove EngineSettings (not needed for workflow logic)
    optimized = optimized.replace(/<EngineSettings[^>]*\/>/g, '');
    optimized = optimized.replace(/<EngineSettings[^>]*>[\s\S]*?<\/EngineSettings>/g, '');
    
    // Remove BrowseEverywhereFiles sections (temp preview data)
    optimized = optimized.replace(/<BrowseEverywhereFiles>[\s\S]*?<\/BrowseEverywhereFiles>/g, '');
    
    // Remove SortInfo sections
    optimized = optimized.replace(/<SortInfo[^>]*>[\s\S]*?<\/SortInfo>/g, '');
    
    // Remove GuiSettings (just UI positioning, not needed for logic)
    optimized = optimized.replace(/<GuiSettings[^>]*>[\s\S]*?<\/GuiSettings>/g, '');
    
    // Remove Constants sections (UI constants)
    optimized = optimized.replace(/<Constants>[\s\S]*?<\/Constants>/g, '');
    
    // Remove excess whitespace and empty lines
    optimized = optimized.replace(/\n\s*\n\s*\n/g, '\n\n');
    optimized = optimized.replace(/^\s+$/gm, '');
    
    return optimized;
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
 * Validates the generated JSON against system node definitions and available file types
 * @param {Object} json - The parsed JSON object with nodes and edges
 * @returns {Object} Validation result with valid flag, errors, warnings, and autoFixed array
 */
function validateGeneratedJson(json) {
    const result = {
        valid: true,
        errors: [],
        warnings: [],
        autoFixed: []
    };

    if (!json || typeof json !== 'object') {
        result.valid = false;
        result.errors.push('Invalid JSON structure: expected an object');
        return result;
    }

    if (!Array.isArray(json.nodes)) {
        result.valid = false;
        result.errors.push('Missing or invalid "nodes" array');
        return result;
    }

    if (!Array.isArray(json.edges)) {
        result.valid = false;
        result.errors.push('Missing or invalid "edges" array');
        return result;
    }

    // Get valid file types
    const validInputFileTypes = allowableFileTypesInput.map(ft => ft.value);
    const validOutputFileTypes = allowableFileTypesOutput.map(ft => ft.value);
    const validNodeTypes = Object.keys(nodeTypeMapper);

    // Track node aliases for uniqueness check
    const nodeAliases = new Set();
    const nodeIds = new Set();

    // Validate each node
    json.nodes.forEach((node, index) => {
        const nodeContext = `Node ${index + 1} (${node.id || 'no-id'})`;

        // Check required structure
        if (!node.type) {
            result.errors.push(`${nodeContext}: Missing "type" property`);
            result.valid = false;
        } else if (!validNodeTypes.includes(node.type)) {
            result.errors.push(`${nodeContext}: Invalid node type "${node.type}". Valid types: ${validNodeTypes.join(', ')}`);
            result.valid = false;
        }

        if (!node.props || typeof node.props !== 'object') {
            result.errors.push(`${nodeContext}: Missing or invalid "props" object`);
            result.valid = false;
            return; // Can't validate further without props
        }

        // Check for unique aliases
        if (node.props.alias) {
            if (nodeAliases.has(node.props.alias)) {
                result.errors.push(`${nodeContext}: Duplicate alias "${node.props.alias}"`);
                result.valid = false;
            }
            nodeAliases.add(node.props.alias);
        } else {
            result.warnings.push(`${nodeContext}: Missing alias property`);
        }

        // Check for unique IDs
        if (node.id) {
            if (nodeIds.has(node.id)) {
                result.errors.push(`${nodeContext}: Duplicate node ID "${node.id}"`);
                result.valid = false;
            }
            nodeIds.add(node.id);
        }

        // Validate type-specific properties
        switch (node.type) {
            case 'input-file':
                validateInputFileNode(node, nodeContext, validInputFileTypes, result);
                break;
            case 'output-file':
                validateOutputFileNode(node, nodeContext, validOutputFileTypes, result);
                break;
            case 'sql-query':
                if (!node.props.queryText) {
                    result.warnings.push(`${nodeContext}: sql-query node missing queryText`);
                }
                break;
            case 'data-merge':
                if (!node.props.joinType) {
                    result.warnings.push(`${nodeContext}: data-merge node missing joinType`);
                }
                if (node.props.joinType !== 'union' && !node.props.leftInput && !node.props.rightInput) {
                    result.warnings.push(`${nodeContext}: data-merge node missing leftInput/rightInput`);
                }
                break;
        }

        // Check required default properties
        const defaultProps = nodeDefaultProperties[node.type];
        if (defaultProps) {
            // Check if any unexpected properties exist
            Object.keys(node.props).forEach(prop => {
                if (!(prop in defaultProps) && prop !== 'id') {
                    result.warnings.push(`${nodeContext}: Unexpected property "${prop}" (not in default properties)`);
                }
            });
        }
    });

    // Validate edges
    json.edges.forEach((edge, index) => {
        if (!edge.source) {
            result.errors.push(`Edge ${index + 1}: Missing "source" property`);
            result.valid = false;
        } else if (!nodeIds.has(edge.source)) {
            result.errors.push(`Edge ${index + 1}: Source node "${edge.source}" does not exist`);
            result.valid = false;
        }

        if (!edge.target) {
            result.errors.push(`Edge ${index + 1}: Missing "target" property`);
            result.valid = false;
        } else if (!nodeIds.has(edge.target)) {
            result.errors.push(`Edge ${index + 1}: Target node "${edge.target}" does not exist`);
            result.valid = false;
        }
    });

    return result;
}

/**
 * Validates input-file node properties
 */
function validateInputFileNode(node, nodeContext, validFileTypes, result) {
    const { props } = node;

    // Validate fileType
    if (!props.fileType) {
        result.errors.push(`${nodeContext}: input-file node missing fileType`);
        result.valid = false;
    } else if (!validFileTypes.includes(props.fileType)) {
        // Auto-fix common issues
        if (props.fileType === 'excel') {
            props.fileType = 'xlsx'; // Auto-fix excel to xlsx
            result.autoFixed.push(`${nodeContext}: Auto-fixed fileType "excel" → "xlsx"`);
        } else {
            result.errors.push(`${nodeContext}: Invalid fileType "${props.fileType}". Valid types for input: ${validFileTypes.join(', ')}`);
            result.valid = false;
        }
    }

    // Validate Excel-specific properties
    if ((props.fileType === 'xlsx' || props.fileType === 'xlsm') && !props.excelSheetName) {
        result.warnings.push(`${nodeContext}: Excel file missing excelSheetName property`);
    }

    // Validate delimited file properties
    if (props.fileType === 'delimited' && !props.fileDelimiter) {
        result.warnings.push(`${nodeContext}: Delimited file missing fileDelimiter property`);
    }

    // Validate CSV/delimited headers
    if ((props.fileType === 'csv' || props.fileType === 'delimited') && !props.fileHasHeaders) {
        result.warnings.push(`${nodeContext}: CSV/delimited file missing fileHasHeaders property`);
    }

    // Validate file source
    if (!props.fileSource) {
        result.warnings.push(`${nodeContext}: Missing fileSource property`);
    } else if (props.fileSource !== 'local' && props.fileSource !== 's3') {
        result.errors.push(`${nodeContext}: Invalid fileSource "${props.fileSource}". Must be "local" or "s3"`);
        result.valid = false;
    }

    // Validate fileName
    if (!props.fileName) {
        result.warnings.push(`${nodeContext}: Missing fileName property`);
    }
}

/**
 * Validates output-file node properties
 */
function validateOutputFileNode(node, nodeContext, validFileTypes, result) {
    const { props } = node;

    // Validate fileType
    if (!props.fileType) {
        result.errors.push(`${nodeContext}: output-file node missing fileType`);
        result.valid = false;
    } else if (!validFileTypes.includes(props.fileType)) {
        // Auto-fix: Excel to CSV
        if (props.fileType === 'excel' || props.fileType === 'xlsx' || props.fileType === 'xlsm') {
            const oldType = props.fileType;
            props.fileType = 'csv';
            // Also fix filename extension
            if (props.fileName && /\.(xlsx|xlsm|xls)$/i.test(props.fileName)) {
                props.fileName = props.fileName.replace(/\.(xlsx|xlsm|xls)$/i, '.csv');
            }
            result.autoFixed.push(`${nodeContext}: Auto-fixed fileType "${oldType}" → "csv" (output nodes don't support Excel)`);
        } else {
            result.errors.push(`${nodeContext}: Invalid fileType "${props.fileType}". Valid types for output: ${validFileTypes.join(', ')}`);
            result.valid = false;
        }
    }

    // Validate sourceName
    if (!props.sourceName) {
        result.warnings.push(`${nodeContext}: output-file node missing sourceName property`);
    }

    // Validate fileTarget
    if (!props.fileTarget) {
        result.warnings.push(`${nodeContext}: Missing fileTarget property`);
    } else if (props.fileTarget !== 'local' && props.fileTarget !== 's3') {
        result.errors.push(`${nodeContext}: Invalid fileTarget "${props.fileTarget}". Must be "local" or "s3"`);
        result.valid = false;
    }

    // Validate fileName
    if (!props.fileName) {
        result.warnings.push(`${nodeContext}: Missing fileName property`);
    }
}

/**
 * Convert Alteryx nodes to Vue Flow nodes
 */
function convertAlteryxNodesToVueFlow(alteryxNodes) {
    const nodes = [];
    const nodeIdMap = {}; // Maps Alteryx ToolID to Vue Flow node ID
    let nodeCounter = 1;

    for (const alteryxNode of alteryxNodes) {
        // Skip container nodes, process their children instead
        if (isContainerNode(alteryxNode)) {
            const childNodes = alteryxNode.ChildNodes?.Node || [];
            const childArray = Array.isArray(childNodes) ? childNodes : [childNodes];
            
            for (const childNode of childArray) {
                const vueNode = createVueFlowNode(childNode, nodeCounter++);
                if (vueNode) {
                    nodes.push(vueNode);
                    nodeIdMap[childNode['@_ToolID']] = vueNode.id;
                }
            }
        } else {
            const vueNode = createVueFlowNode(alteryxNode, nodeCounter++);
            if (vueNode) {
                nodes.push(vueNode);
                nodeIdMap[alteryxNode['@_ToolID']] = vueNode.id;
            }
        }
    }

    return { nodes, nodeIdMap };
}

/**
 * Check if node is a container
 */
function isContainerNode(node) {
    const plugin = node.GuiSettings?.['@_Plugin'];
    return plugin === 'AlteryxGuiToolkit.ToolContainer.ToolContainer';
}

/**
 * Create a Vue Flow node from an Alteryx node
 */
function createVueFlowNode(alteryxNode, nodeIndex) {
    const toolId = alteryxNode['@_ToolID'];
    const plugin = alteryxNode.GuiSettings?.['@_Plugin'];
    const position = alteryxNode.GuiSettings?.Position;
    const config = alteryxNode.Properties?.Configuration;
    const annotation = alteryxNode.Properties?.Annotation;

    if (!plugin) {
        return null; // Skip nodes without plugin info
    }

    // Determine node type and create appropriate Vue Flow node
    const nodeMapping = mapAlteryxToolToVueFlowNode(plugin, config, annotation);
    
    if (!nodeMapping) {
        console.warn(`Unknown Alteryx tool: ${plugin}`);
        return null;
    }

    const nodeId = `dndnode_${nodeIndex}`;
    
    const node = {
        id: nodeId,
        type: nodeMapping.type,
        position: {
            x: parseFloat(position?.['@_x']) || 0,
            y: parseFloat(position?.['@_y']) || 0
        },
        initialized: false,
        validate: true,
        data: {
            label: nodeId,
            toolbarPosition: 'top',
            height: 125,
            width: 125,
            props: { ...defaultProps[nodeMapping.type] },
            inputNodes: []
        }
    };

    // Set node properties based on Alteryx configuration
    setNodeProperties(node, nodeMapping, config, annotation, alteryxNode);

    return node;
}

/**
 * Map Alteryx tool to Vue Flow node type
 */
function mapAlteryxToolToVueFlowNode(plugin, config, annotation) {
    const pluginName = plugin.split('.').pop();

    // Input tools
    if (plugin.includes('DbFileInput')) {
        const file = config?.File || '';
        const fileFormat = config?.File?.['@_FileFormat'];
        
        // All file inputs should be input-file type, including Excel
        return { type: 'input-file', alteryxType: 'DbFileInput' };
    }

    // Output tools
    if (plugin.includes('DbFileOutput')) {
        return { type: 'output-file', alteryxType: 'DbFileOutput' };
    }
    if (plugin.includes('BrowseV2')) {
        return { type: 'output-file', alteryxType: 'Browse' };
    }

    // Transform tools
    if (pluginName === 'AlteryxSelect') {
        return { type: 'data-transform', alteryxType: 'Select' };
    }
    if (pluginName === 'Formula') {
        return { type: 'data-transform', alteryxType: 'Formula' };
    }
    if (pluginName === 'MultiFieldFormula') {
        return { type: 'data-transform', alteryxType: 'MultiFieldFormula' };
    }
    if (pluginName === 'Filter') {
        return { type: 'data-transform', alteryxType: 'Filter' };
    }
    if (pluginName === 'Sort') {
        return { type: 'data-transform', alteryxType: 'Sort' };
    }
    if (pluginName === 'Unique') {
        return { type: 'data-transform', alteryxType: 'Unique' };
    }
    if (pluginName === 'Sample') {
        return { type: 'data-transform', alteryxType: 'Sample' };
    }
    if (pluginName === 'TextToColumns') {
        return { type: 'data-transform', alteryxType: 'TextToColumns' };
    }
    if (pluginName === 'DynamicRename') {
        return { type: 'data-transform', alteryxType: 'DynamicRename' };
    }

    // Restructure tools → sql-query (these require UNION ALL / CASE+SUM / GROUP BY)
    if (pluginName === 'Transpose') {
        return { type: 'sql-query', alteryxType: 'Transpose' };
    }
    if (pluginName === 'CrossTab') {
        return { type: 'sql-query', alteryxType: 'CrossTab' };
    }
    if (pluginName === 'Summarize') {
        return { type: 'sql-query', alteryxType: 'Summarize' };
    }

    // Join/Merge tools
    if (pluginName === 'Join') {
        // Check join keys to decide data-merge vs sql-query
        const joinDecision = analyzeJoinKeys(config);
        if (joinDecision.useSqlQuery) {
            return { type: 'sql-query', alteryxType: 'Join', joinAnalysis: joinDecision };
        }
        return { type: 'data-merge', alteryxType: 'Join', joinAnalysis: joinDecision };
    }
    if (pluginName === 'Union') {
        return { type: 'data-merge', alteryxType: 'Union' };
    }
    if (pluginName === 'FindReplace') {
        return { type: 'sql-query', alteryxType: 'FindReplace' };
    }
    if (pluginName === 'AppendFields') {
        return { type: 'sql-query', alteryxType: 'AppendFields' };
    }

    // Unknown tool - map to transform as default
    return { type: 'data-transform', alteryxType: pluginName };
}

/**
 * Set properties for Vue Flow node based on Alteryx configuration
 */
function setNodeProperties(node, nodeMapping, config, annotation, alteryxNode) {
    const defaultAnnotationText = annotation?.DefaultAnnotationText || '';
    const description = annotation?.Name || defaultAnnotationText || nodeMapping.alteryxType;

    // Set common properties
    node.data.props.name = nodeMapping.alteryxType;
    node.data.props.description = description;
    node.data.props.alias = `node_${node.id}`;

    // Set type-specific properties
    switch (node.type) {
        case 'input-file':
            setInputFileProperties(node, config, nodeMapping);
            break;
        case 'input-database':
            setInputDatabaseProperties(node, config, nodeMapping);
            break;
        case 'output-file':
            setOutputFileProperties(node, config, nodeMapping);
            break;
        case 'data-transform':
            setTransformProperties(node, config, nodeMapping);
            break;
        case 'data-merge':
            setMergeProperties(node, config, nodeMapping);
            break;
        case 'sql-query':
            setSqlQueryProperties(node, config, nodeMapping);
            break;
    }
}

/**
 * Set properties for input file nodes
 */
function setInputFileProperties(node, config, nodeMapping) {
    const file = config?.File || '';
    const formatOptions = config?.FormatSpecificOptions || {};

    node.data.props.fileSource = file.startsWith('s3://') ? 's3' : 'local';
    
    // Extract file name (handle Excel files with ||| separator)
    let filePath = file;
    if (file.includes('|||')) {
        filePath = file.split('|||')[0]; // Get just the file path part for Excel
    }
    const fileName = filePath.split(/[\\\/]/).pop().split('?')[0];
    node.data.props.fileName = fileName;

    // Determine file type
    if (file.toLowerCase().endsWith('.csv') || config?.File?.['@_FileFormat'] === '0') {
        node.data.props.fileType = 'csv';
        node.data.props.fileDelimiter = formatOptions.Delimeter || ',';
        node.data.props.fileHasHeaders = formatOptions.HeaderRow === 'True' ? 'yes' : 'no';
    } else if (file.toLowerCase().endsWith('.xlsx') || file.toLowerCase().endsWith('.xls') || config?.File?.['@_FileFormat'] === '25') {
        // Determine specific Excel file type based on extension
        if (file.toLowerCase().endsWith('.xlsm')) {
            node.data.props.fileType = 'xlsm';
        } else {
            node.data.props.fileType = 'xlsx';
        }
        
        // Extract sheet name from file path (format: path|||'SheetName$' or path|||`SheetName$`)
        if (file.includes('|||')) {
            const sheetPart = file.split('|||')[1] || '';
            // Remove single quotes or backticks from start and end
            let cleanedSheet = sheetPart.trim();
            cleanedSheet = cleanedSheet.replace(/^['`]|['`]$/g, '');
            // Remove dollar sign from end only
            cleanedSheet = cleanedSheet.replace(/\$$/, '');
            node.data.props.excelSheetName = cleanedSheet;
        }
        
        // Handle ImportLine for determining if file has headers
        // ImportLine="1" → Start from row 1 (row 1 is data, NO headers)
        // ImportLine="2" → Skip row 1 (row 1 is header, data starts row 2, HAS headers)
        const importLine = formatOptions.ImportLine;
        const firstRowData = formatOptions.FirstRowData;
        if (importLine === '2' || firstRowData === 'False') {
            node.data.props.fileHasHeaders = 'yes';
        } else if (importLine === '1') {
            node.data.props.fileHasHeaders = 'no';
        }
    } else if (file.toLowerCase().endsWith('.json')) {
        node.data.props.fileType = 'json';
    } else if (file.toLowerCase().endsWith('.parquet')) {
        node.data.props.fileType = 'parquet';
    } else {
        node.data.props.fileType = 'text';
    }
}

/**
 * Set properties for input database nodes
 */
function setInputDatabaseProperties(node, config, nodeMapping) {
    const file = config?.File || '';
    
    if (file.includes('|||')) {
        const [filePath, query] = file.split('|||');
        node.data.props.fileName = filePath.split(/[\\\/]/).pop();
        // Clean sheet name: remove single quotes or backticks from start/end, remove $ from end
        let cleanedSheet = query?.trim() || '';
        cleanedSheet = cleanedSheet.replace(/^['`]|['`]$/g, '');
        cleanedSheet = cleanedSheet.replace(/\$$/, '');
        node.data.props.table = cleanedSheet;
    }
    
    node.data.props.client = 'excel'; // Treating Excel as a database query
    node.data.props.queryText = `SELECT * FROM ${node.data.props.table || 'table'}`;
}

/**
 * Set properties for output file nodes
 */
function setOutputFileProperties(node, config, nodeMapping) {
    const file = config?.File || '';
    
    // Handle Excel files with ||| separator
    let filePath = file;
    if (file.includes('|||')) {
        filePath = file.split('|||')[0]; // Get just the file path part for Excel
        const sheetPart = file.split('|||')[1];
        if (sheetPart) {
            // Clean sheet name: remove single quotes or backticks from start/end, remove $ from end
            let cleanedSheet = sheetPart.trim();
            cleanedSheet = cleanedSheet.replace(/^['`]|['`]$/g, '');
            cleanedSheet = cleanedSheet.replace(/\$$/, '');
            node.data.props.tableName = cleanedSheet;
        }
    }
    
    let fileName = filePath.split(/[\\\/]/).pop().split('?')[0];
    node.data.props.fileTarget = file.startsWith('s3://') ? 's3' : 'local';
    
    // Determine output file type based on extension
    // NOTE: Output nodes don't support Excel - convert to CSV
    if (file.toLowerCase().endsWith('.csv')) {
        node.data.props.fileType = 'csv';
    } else if (file.toLowerCase().endsWith('.xlsm') || file.toLowerCase().endsWith('.xlsx') || file.toLowerCase().endsWith('.xls')) {
        // Excel not supported for output - convert to CSV
        node.data.props.fileType = 'csv';
        // Change file extension from .xlsx/.xlsm/.xls to .csv
        fileName = fileName.replace(/\.(xlsx|xlsm|xls)$/i, '.csv');
        // Add note to description if tableName (sheet name) was extracted
        if (node.data.props.tableName) {
            const sheetNote = ` (from Excel sheet: ${node.data.props.tableName})`;
            node.data.props.description = (node.data.props.description || '') + sheetNote;
        }
    } else if (file.toLowerCase().endsWith('.json')) {
        node.data.props.fileType = 'json';
    } else if (file.toLowerCase().endsWith('.xml')) {
        node.data.props.fileType = 'xml';
    } else if (file.toLowerCase().endsWith('.parquet')) {
        node.data.props.fileType = 'parquet';
    } else {
        node.data.props.fileType = 'csv'; // Default
    }
    
    node.data.props.fileName = fileName;
}

/**
 * Set properties for transform nodes
 */
function setTransformProperties(node, config, nodeMapping) {
    const props = node.data.props;
    
    switch (nodeMapping.alteryxType) {
        case 'Select':
            // Column selection/deselection
            props.columnMapping = extractSelectFields(config);
            break;
        case 'Formula':
        case 'MultiFieldFormula':
            // Formula transformations - store as description
            const formulas = extractFormulas(config);
            if (formulas.length > 0) {
                props.description = `${props.description}: ${formulas.join(', ')}`;
            }
            break;
        case 'Filter':
            // Filter conditions
            const filterCondition = extractFilterCondition(config);
            if (filterCondition) {
                props.description = `${props.description}: ${filterCondition}`;
            }
            break;
        case 'Sort':
            // Sort configuration
            const sortFields = extractSortFields(config);
            if (sortFields.length > 0) {
                props.description = `${props.description}: Sort by ${sortFields.join(', ')}`;
            }
            break;
        case 'TextToColumns':
            // Text parsing
            const delimiter = config?.Delimeters || '|';
            const field = config?.Field || 'Field_1';
            props.description = `${props.description}: Split ${field} by '${delimiter}'`;
            break;
    }
}

/**
 * Set properties for sql-query nodes (Transpose, CrossTab, Summarize)
 */
function setSqlQueryProperties(node, config, nodeMapping) {
    const props = node.data.props;

    switch (nodeMapping.alteryxType) {
        case 'Transpose': {
            // Transpose (Unpivot): wide → tall using UNION ALL pattern
            const keyFields = extractKeyFields(config);
            const dataFields = extractDataFields(config);
            
            if (dataFields.length > 0) {
                // Build UNION ALL query — one SELECT per data field
                const selectStatements = dataFields.map(dataCol => {
                    const keySelect = keyFields.map(k => `[${k}]`).join(', ');
                    const keyPrefix = keySelect ? `${keySelect}, ` : '';
                    return `SELECT ${keyPrefix}'${dataCol}' AS [Name], [${dataCol}] AS [Value] FROM {source}`;
                });
                props.queryText = selectStatements.join(' UNION ALL ');
                props.description = `Unpivot: ${dataFields.length} columns → rows` +
                    (keyFields.length > 0 ? ` (keys: ${keyFields.join(', ')})` : '');
            } else {
                props.description = `Transpose (no data fields found in XML — requires AI completion)`;
            }
            break;
        }
        case 'CrossTab': {
            // CrossTab (Pivot): tall → wide using CASE/SUM pattern
            const groupFields = extractGroupFields(config);
            const headerField = config?.HeaderField || '';
            const dataField = config?.DataField || '';
            const method = config?.Method || 'Sum';
            
            props.description = `Pivot: ${headerField} → columns, ${method}(${dataField})` +
                (groupFields.length > 0 ? ` grouped by ${groupFields.join(', ')}` : '');
            // Note: actual pivoted column names come from data values, so queryText 
            // must be completed by AI with actual header values from RecordInfo
            break;
        }
        case 'Summarize': {
            // Summarize: GROUP BY with aggregations
            const summarizeFields = extractSummarizeFields(config);
            const groupByFields = summarizeFields.filter(f => f.action === 'GroupBy').map(f => f.field);
            const aggFields = summarizeFields.filter(f => f.action !== 'GroupBy');
            
            if (summarizeFields.length > 0) {
                const aggDescriptions = aggFields.map(f => `${f.action}(${f.field})`).join(', ');
                props.description = `Summarize: ${aggDescriptions}` +
                    (groupByFields.length > 0 ? ` by ${groupByFields.join(', ')}` : '');
                
                // Build GROUP BY query
                const selectParts = [];
                for (const sf of summarizeFields) {
                    if (sf.action === 'GroupBy') {
                        selectParts.push(`[${sf.field}]`);
                    } else {
                        const outputName = sf.rename || sf.field;
                        selectParts.push(`${sf.action.toUpperCase()}([${sf.field}]) AS [${outputName}]`);
                    }
                }
                const groupByClause = groupByFields.length > 0 
                    ? ` GROUP BY ${groupByFields.map(f => `[${f}]`).join(', ')}` 
                    : '';
                props.queryText = `SELECT ${selectParts.join(', ')} FROM {source}${groupByClause}`;
            } else {
                props.description = `Summarize (no fields found in XML — requires AI completion)`;
            }
            break;
        }
        case 'Join': {
            // Join with different key names or multi-key → sql-query with ON clause
            const analysis = nodeMapping.joinAnalysis || {};
            const leftKeys = analysis.leftKeys || [];
            const rightKeys = analysis.rightKeys || [];
            const joinType = analysis.joinType || 'inner';
            
            if (joinType === 'cross') {
                props.queryText = `SELECT l.*, r.* FROM {left_source} l CROSS JOIN {right_source} r`;
                props.description = `Cross Join (AppendFields)`;
            } else if (leftKeys.length > 0) {
                // Build ON clause with left/right key pairs
                const joinTypeSQL = joinType === 'inner' ? 'INNER' : 
                                    joinType === 'left' ? 'LEFT' : 
                                    joinType === 'right' ? 'RIGHT' : 
                                    joinType === 'outer' ? 'FULL OUTER' : 'INNER';
                const onClauses = leftKeys.map((lk, i) => {
                    const rk = rightKeys[i] || lk;
                    return `l.[${lk}] = r.[${rk}]`;
                });
                props.queryText = `SELECT l.*, r.* FROM {left_source} l ${joinTypeSQL} JOIN {right_source} r ON ${onClauses.join(' AND ')}`;
                props.description = `Join: ${joinTypeSQL} on ${onClauses.map((_, i) => `${leftKeys[i]}=${rightKeys[i] || leftKeys[i]}`).join(', ')}`;
            }
            break;
        }
        case 'FindReplace': {
            props.description = `FindReplace → LEFT JOIN with COALESCE`;
            break;
        }
        case 'AppendFields': {
            props.queryText = `SELECT t.*, s.* FROM {targets_source} t CROSS JOIN {source_source} s`;
            props.description = `AppendFields → CROSS JOIN`;
            break;
        }
    }
}

/**
 * Extract DataFields from Transpose configuration
 */
function extractDataFields(config) {
    const fields = [];
    const dataFields = config?.DataFields?.Field;
    
    if (!dataFields) return fields;
    
    const fieldArray = Array.isArray(dataFields) ? dataFields : [dataFields];
    
    for (const field of fieldArray) {
        const fieldName = field['@_field'] || (typeof field === 'string' ? field : '');
        const selected = field['@_selected'];
        
        // Only include if selected="True" and not the *Unknown wildcard
        if (fieldName && fieldName !== '*Unknown' && (selected === 'True' || selected === true)) {
            fields.push(fieldName);
        }
    }
    
    return fields;
}

/**
 * Extract GroupFields from CrossTab configuration
 */
function extractGroupFields(config) {
    const fields = [];
    const groupFields = config?.GroupFields?.Field;
    
    if (!groupFields) return fields;
    
    const fieldArray = Array.isArray(groupFields) ? groupFields : [groupFields];
    
    for (const field of fieldArray) {
        if (field['@_field']) {
            fields.push(field['@_field']);
        } else if (typeof field === 'string') {
            fields.push(field);
        }
    }
    
    return fields;
}

/**
 * Extract SummarizeField entries from Summarize configuration
 */
function extractSummarizeFields(config) {
    const fields = [];
    const summarizeFields = config?.SummarizeFields?.SummarizeField;
    
    if (!summarizeFields) return fields;
    
    const fieldArray = Array.isArray(summarizeFields) ? summarizeFields : [summarizeFields];
    
    for (const sf of fieldArray) {
        const field = sf['@_field'] || sf.field || '';
        const action = sf['@_action'] || sf.action || 'GroupBy';
        const rename = sf['@_rename'] || sf.rename || '';
        if (field) {
            fields.push({ field, action, rename });
        }
    }
    
    return fields;
}

/**
 * Set properties for merge/join nodes
 */
function setMergeProperties(node, config, nodeMapping) {
    const props = node.data.props;
    
    switch (nodeMapping.alteryxType) {
        case 'Join':
            // Extract join configuration
            const joinInfo = extractJoinInfo(config);
            props.joinType = joinInfo.type || 'inner';
            props.joinKey = joinInfo.keys.join(', ');
            
            // Store SelectConfiguration information for field selection
            if (joinInfo.leftFieldInfo) {
                props.leftFieldInfo = joinInfo.leftFieldInfo;
            }
            if (joinInfo.rightFieldInfo) {
                props.rightFieldInfo = joinInfo.rightFieldInfo;
            }
            if (joinInfo.joinFieldInfo) {
                props.joinFieldInfo = joinInfo.joinFieldInfo;
            }
            
            props.description = `${props.description}: ${props.joinType} join on ${props.joinKey}`;
            break;
        case 'Union':
            props.joinType = 'union';
            props.description = `${props.description}: Union all inputs`;
            break;
    }
}

/**
 * Helper functions to extract configuration details
 */
function extractSelectFields(config) {
    const fields = [];
    const selectFields = config?.SelectFields?.SelectField;
    
    if (!selectFields) return fields;
    
    const fieldArray = Array.isArray(selectFields) ? selectFields : [selectFields];
    
    for (const field of fieldArray) {
        // Map Alteryx Select field to columnMapping structure
        // Always include all fields by default (user can deselect in UI if needed)
        const source = field['@_field'];
        const target = field['@_rename'] || field['@_field'];
        
        fields.push({
            include: true, // Always true by default for Alteryx conversions
            source: source,
            target: target,
            dataType: null, // No type casting by default
            dataLength: '',
            dataPrecision: '',
            transform: '',
            existing: true
        });
    }
    
    return fields;
}

function extractFormulas(config) {
    const formulas = [];
    const formulaFields = config?.FormulaFields?.FormulaField;
    
    if (!formulaFields) return formulas;
    
    const fieldArray = Array.isArray(formulaFields) ? formulaFields : [formulaFields];
    
    for (const field of fieldArray) {
        const fieldName = field['@_field'];
        const expression = field['@_expression'];
        if (fieldName && expression) {
            formulas.push(`${fieldName} = ${expression}`);
        }
    }
    
    return formulas;
}

function extractFilterCondition(config) {
    const mode = config?.Mode;
    const simpleConfig = config?.Simple;
    
    if (mode === 'Simple' && simpleConfig) {
        const operator = simpleConfig.Operator;
        const field = simpleConfig.Field;
        const value = simpleConfig.Value || '';
        return `${field} ${operator} ${value}`;
    }
    
    return null;
}

function extractSortFields(config) {
    const fields = [];
    const sortInfo = config?.SortInfo?.Field;
    
    if (!sortInfo) return fields;
    
    const fieldArray = Array.isArray(sortInfo) ? sortInfo : [sortInfo];
    
    for (const field of fieldArray) {
        const fieldName = field['@_field'];
        const order = field['@_order'] || 'Ascending';
        fields.push(`${fieldName} (${order})`);
    }
    
    return fields;
}

function extractKeyFields(config) {
    const fields = [];
    const keyFields = config?.KeyFields?.Field;
    
    if (!keyFields) return fields;
    
    const fieldArray = Array.isArray(keyFields) ? keyFields : [keyFields];
    
    for (const field of fieldArray) {
        if (field['@_field']) {
            fields.push(field['@_field']);
        } else if (typeof field === 'string') {
            fields.push(field);
        }
    }
    
    return fields;
}

/**
 * Analyze Alteryx Join keys to decide data-merge vs sql-query.
 * Rules:
 *   - 1 key, SAME name both sides → data-merge
 *   - 1 key, DIFFERENT names → sql-query (ON clause with different column names)
 *   - 2+ keys → sql-query (multi-column ON clause)
 *   - AppendFields (joinByRecordPos) → sql-query CROSS JOIN
 */
function analyzeJoinKeys(config) {
    const result = { useSqlQuery: false, leftKeys: [], rightKeys: [], joinType: 'inner' };

    const joinInfoArr = config?.JoinInfo;
    if (!joinInfoArr || !Array.isArray(joinInfoArr)) return result;

    const leftJoin = joinInfoArr.find(j => j['@_connection'] === 'Left');
    const rightJoin = joinInfoArr.find(j => j['@_connection'] === 'Right');

    if (!leftJoin) return result;

    // Extract left keys
    const leftFields = leftJoin.Field;
    const leftFieldArray = Array.isArray(leftFields) ? leftFields : (leftFields ? [leftFields] : []);
    for (const field of leftFieldArray) {
        result.leftKeys.push(field['@_field'] || (typeof field === 'string' ? field : ''));
    }

    // Extract right keys
    if (rightJoin) {
        const rightFields = rightJoin.Field;
        const rightFieldArray = Array.isArray(rightFields) ? rightFields : (rightFields ? [rightFields] : []);
        for (const field of rightFieldArray) {
            result.rightKeys.push(field['@_field'] || (typeof field === 'string' ? field : ''));
        }
    } else {
        // If no right JoinInfo, assume same key names as left
        result.rightKeys = [...result.leftKeys];
    }

    // Cross join detection
    if (config?.['@_joinByRecordPos'] === 'True') {
        result.joinType = 'cross';
        result.useSqlQuery = true;
        return result;
    }

    // Multi-key → sql-query
    if (result.leftKeys.length > 1) {
        result.useSqlQuery = true;
        return result;
    }

    // Different key names → sql-query
    if (result.leftKeys.length === 1 && result.rightKeys.length === 1) {
        if (result.leftKeys[0] !== result.rightKeys[0]) {
            result.useSqlQuery = true;
        }
    }

    return result;
}

function extractJoinInfo(config) {
    const joinInfo = { type: 'inner', keys: [], leftFieldInfo: null, rightFieldInfo: null, joinFieldInfo: null };
    const leftJoin = config?.JoinInfo?.find?.(j => j['@_connection'] === 'Left');
    
    if (!leftJoin) return joinInfo;
    
    const fields = leftJoin.Field;
    const fieldArray = Array.isArray(fields) ? fields : [fields];
    
    for (const field of fieldArray) {
        if (field['@_field']) {
            joinInfo.keys.push(field['@_field']);
        } else if (typeof field === 'string') {
            joinInfo.keys.push(field);
        }
    }
    
    // Determine join type based on configuration
    if (config?.['@_joinByRecordPos'] === 'True') {
        joinInfo.type = 'cross';
    }
    
    // Parse SelectConfiguration to determine which fields to select from each side
    const selectConfig = config?.SelectConfiguration;
    if (selectConfig) {
        // SelectConfiguration can be an array of Configuration objects
        const configurations = Array.isArray(selectConfig.Configuration) 
            ? selectConfig.Configuration 
            : (selectConfig.Configuration ? [selectConfig.Configuration] : []);
        
        for (const configuration of configurations) {
            const outputConnection = configuration['@_outputConnection'];
            const selectFields = configuration.SelectField;
            
            if (!selectFields) continue;
            
            const selectFieldArray = Array.isArray(selectFields) ? selectFields : [selectFields];
            const excludedFields = [];
            let includeAllOthers = false;
            
            for (const selectField of selectFieldArray) {
                const field = selectField['@_field'];
                const selected = selectField['@_selected'];
                
                // Check if *Unknown wildcard is selected (means include all other fields)
                if (field === '*Unknown' && (selected === 'True' || selected === true)) {
                    includeAllOthers = true;
                }
                
                // Track fields that are explicitly excluded (selected="False")
                if (selected === 'False' || selected === false) {
                    excludedFields.push(field);
                }
            }
            
            // Store field selection info based on output connection
            const fieldInfo = { excludedFields, includeAllOthers };
            
            if (outputConnection === 'Left') {
                joinInfo.leftFieldInfo = fieldInfo;
            } else if (outputConnection === 'Right') {
                joinInfo.rightFieldInfo = fieldInfo;
            } else if (outputConnection === 'Join') {
                joinInfo.joinFieldInfo = fieldInfo;
            }
        }
    }
    
    return joinInfo;
}

/**
 * Convert Alteryx connections to Vue Flow edges
 */
function convertAlteryxConnectionsToEdges(connections, nodeIdMap) {
    const edges = [];
    let edgeCounter = 1;

    for (const connection of connections) {
        const origin = connection.Origin;
        const destination = connection.Destination;
        
        if (!origin || !destination) continue;

        const sourceToolId = origin['@_ToolID'];
        const targetToolId = destination['@_ToolID'];
        
        const sourceNodeId = nodeIdMap[sourceToolId];
        const targetNodeId = nodeIdMap[targetToolId];
        
        if (!sourceNodeId || !targetNodeId) {
            console.warn(`Skipping connection: source or target node not found (${sourceToolId} -> ${targetToolId})`);
            continue;
        }

        const edge = {
            id: `xy-edge__${sourceNodeId}-${targetNodeId}-${edgeCounter++}`,
            source: sourceNodeId,
            target: targetNodeId,
            type: 'default',
            sourceHandle: origin['@_Connection'] || 'Output',
            targetHandle: destination['@_Connection'] || 'Input'
        };

        edges.push(edge);
    }

    return edges;
}

/**
 * Ensures all Transform node columns have include=true.
 * This is a safety check for Alteryx conversions to prevent missing columns.
 * Modifies the simpleJson object in-place.
 * 
 * @param {Object} simpleJson - The workflow JSON object
 */
function ensureTransformColumnsSelected(simpleJson) {
    if (!simpleJson || !simpleJson.nodes || !Array.isArray(simpleJson.nodes)) {
        return;
    }

    let fixedCount = 0;
    
    for (const node of simpleJson.nodes) {
        // Only process data-transform nodes
        if (node.type !== 'data-transform') continue;
        
        // Check if columnMapping exists
        if (!node.props || !node.props.columnMapping || !Array.isArray(node.props.columnMapping)) {
            continue;
        }

        // Ensure all columns have include=true
        for (const column of node.props.columnMapping) {
            if (column.include !== true) {
                column.include = true;
                fixedCount++;
            }
        }
    }

    if (fixedCount > 0) {
        console.log(`✓ Auto-selected ${fixedCount} Transform columns that were not selected`);
    }
}

module.exports = {
    alteryx2json
};
