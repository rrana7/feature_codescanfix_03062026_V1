const path = require('path');
const yaml = require('js-yaml');
const { format } = require('sql-formatter');

// SQL converter module
const { convertSQLSyntax } = require('./sqlSyntaxConverter.js');

// SQL parser module to extract tables
const { extractTableReferences } = require('./sqlParser.js');

// Import module for env var management
const { lookupEnvVars, setEnvVars } = require('./manageEnvVars.js');

/**
 * Main function to convert a YAML string or buffer to a Vue Flow JSON object.
 *
 * @param {string|Buffer} yamlStr The YAML content as a string or buffer.
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @returns {Object} The Vue Flow JSON object.
 */
function yaml2json(yamlStr, envVars) {
    // Flow data to return
    const flowData = {
        id: 0,
        flow: {
            nodes: [],
            edges: [],
            position: [0, 0],
            zoom: 1,
            viewport: { x: 0, y: 0, zoom: 1 }
        }
    };

    // Convert YAML into Vue Flow nodes
    const nodeData = convertYamlToJson(yamlStr, envVars);
    
    // Add node data to the flow
    flowData.id = nodeData.length;
    flowData.flow.nodes = nodeData;
    
    // Derive the edges using the nodes array
    const edgeData = createEdgesFromNodes(nodeData);

    // Add edge data to the flow
    flowData.flow.edges = edgeData;

    // Return the flow
    return flowData;
}

// Default props structure based on the provided list
const defaultProps = require(path.join(__dirname, '../data/nodeDefaultProperties.json'));

/**
 * Takes a YAML string, parses it, and converts it to an array of JSON node data structures.
 * @param {string} yamlString - The YAML string to process.
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @returns {Object[]} - An array of JSON node data structures.
 */
function convertYamlToJson(yamlString, envVars) {
    let yamlContent = yaml.load(yamlString);

    if (!yamlContent.actions || !Array.isArray(yamlContent.actions)) {
        throw new Error('Invalid YAML format: actions section is missing or is not an array.');
    }

    const nodes = [];
    const aliasMap = {}; // A map to store nodes by alias for easy lookup.

    const addInputNode = (node, alias) => {
        if (aliasMap[alias]) {
            node.data.inputNodes.push({
                title: alias,
                value: {
                    id: aliasMap[alias].id,
                    alias: alias,
                    type: aliasMap[alias].type
                }
            });
        }
    };

    for (let i = 0; i < yamlContent.actions.length; i++) {
        const actionEntry = yamlContent.actions[i];
        const node = {
            id: `dndnode_${i + 1}`,
            type: '',
            position: { x: 0, y: 0 },
            initialized: false,
            validate: true,
            data: {
                label: `dndnode_${i + 1}`,
                toolbarPosition: 'top',
                height: 125,
                width: 125,
                props: {},
                inputNodes: []
            }
        };

        // Is this an action?
        let action = actionEntry.action;
        let nodeType;
        switch (action) {
            case 'EXTRACT': {
                const readFormat = actionEntry.readFormat?.toLowerCase();
                
                // Case #1: should this actually be a MERGE action?
                if (readFormat === 'sql' && !actionEntry.dataBackbone) {
                    action = 'MERGE';
                
                // Case #2: looks like a proper EXTRACT
                } else {
                    if (readFormat === 'sql') {
                        nodeType = 'input-database';
                    } else {
                        nodeType = 'input-file';
                    }
                    
                    node.type = nodeType;
                    setDefaultProps(node, nodeType);

                    node.data.props.description = actionEntry.name;
                    node.data.props.alias = sanitizeNodeName(actionEntry.dataframe);
                    node.data.props.dataBackbone = actionEntry.dataBackbone || '';

                    // Parse data backbone if present
                    const parsedBackbone = parseDataBackbone(actionEntry.dataBackbone);
                    
                    if (nodeType === 'input-database') {
                        node.data.props.queryText = formatSqlWithEnvVars(actionEntry.sql, { indent: '    ' });
                        node.data.props.client = 'glue';
                        node.data.props.database = parsedBackbone.name ? `\$\{${ parsedBackbone.name }.glue_database_name\}` : '';
                        node.data.props.table = parsedBackbone.name ? `\$\{${ parsedBackbone.name }.glue_table_name\}` : '';
                    } else {
            // Parse file type from readFormat
            node.data.props.fileType = encodeFileType(lookupEnvVars(actionEntry.readFormat, envVars));

            const dataFileLocation = lookupEnvVars(actionEntry.dataFileLocation, envVars);
            
            // Enhanced S3 detection: check for s3:// prefix or if location contains S3 indicators
            const isS3Location = dataFileLocation && (
                dataFileLocation.toLowerCase().startsWith('s3://') ||
                dataFileLocation.toLowerCase().includes('amazonaws.com') ||
                dataFileLocation.toLowerCase().includes('s3.') ||
                // If readFormat is present and dataFileLocation doesn't look like a local path, assume S3
                (actionEntry.readFormat && !dataFileLocation.match(/^[a-zA-Z]:\\|^\/|^\./))
            );
            
            node.data.props.fileSource = isS3Location ? 's3' : 'local';
            
            if (node.data.props.fileSource === 's3') {
                node.data.props.s3BucketName = setEnvVars(extractBucket(dataFileLocation), envVars, actionEntry.dataFileLocation);
                node.data.props.s3FilePath = setEnvVars(extractFilePath(dataFileLocation), envVars, actionEntry.dataFileLocation);
            } else {
                node.data.props.fileName = actionEntry.dataFileLocation;
            }

            if (['csv', 'delimited'].includes(node.data.props.fileType)) {
                const [header, inferschema] = extractOptions(actionEntry.fileReadOptions);
                node.data.props.fileHasHeaders = header ? 'yes' : 'no';
            } else {
                node.data.props.fileHasHeaders = 'no';
            }
                    }

                    // Parse cacheDF for both input-database and input-file nodes
                    if (actionEntry.cacheDF !== undefined) {
                        if (typeof actionEntry.cacheDF === 'string') {
                            node.data.props.cacheDF = actionEntry.cacheDF.toUpperCase() === 'Y';
                        } else {
                            node.data.props.cacheDF = Boolean(actionEntry.cacheDF);
                        }
                    }

                    node.data.props.srcNumberOfRepartitions = actionEntry.srcNumberOfRepartitions || null;

                    break;
                }
            }

            case 'MERGE': {
                nodeType = 'sql-query';
                node.type = nodeType;
                setDefaultProps(node, nodeType);
                node.data.props.description = actionEntry.name;
                node.data.props.alias = sanitizeNodeName(actionEntry.dataframe);
                node.data.props.queryText = formatSqlWithEnvVars(actionEntry.sql, { indent: '    ' });
                node.data.props.dataFileLocation = actionEntry.dataFileLocation || null;

                // Add input node information
                try {
                    const cleanSQL = convertSQLSyntax(lookupEnvVars(node.data.props.queryText, envVars), 'sparkSQLToAlaSQL');
                    const tableReferences = new Set(extractTableReferences(cleanSQL));
                    for (const alias in aliasMap) {
                        const aliasLower = alias.trim().toLowerCase();
                        if (tableReferences.has(aliasLower)) {
                            addInputNode(node, alias);
                        }
                    }
                } catch (err) {
                    console.warn(`Error extracting table references from SQL query in ${ node.type } node ${ node.id }: ${ err.message }`);
                    
                    // Revert to more naive approach
                    for (const alias in aliasMap) {
                        if (node.data.props.queryText.includes(alias)) {
                            const tableRE = new RegExp(`(?:^|[\\s,;])${ alias }(?:$|[\\s,;])`, 'i');
                            if (tableRE.test(node.data.props.queryText)) {
                                addInputNode(node, alias);
                            }
                        }
                    }
                }

                // Parse cacheDF for sql-query nodes (MERGE)
                if (actionEntry.cacheDF !== undefined) {
                    if (typeof actionEntry.cacheDF === 'string') {
                        node.data.props.cacheDF = actionEntry.cacheDF.toUpperCase() === 'Y';
                    } else {
                        node.data.props.cacheDF = Boolean(actionEntry.cacheDF);
                    }
                }

                break;
            }

            case 'TRANSFORM': {
                nodeType = 'data-transform';
                node.type = nodeType;
                setDefaultProps(node, nodeType);
                node.data.props.description = actionEntry.name;
                node.data.props.alias = sanitizeNodeName(actionEntry.trgDataframe);
                
                node.data.props.columnMapping = actionEntry.attributes.map(attr => {
                    // Parse CAST expression if present
                    let transform = '', dataType = null, dataLength = '', dataPrecision = '', source = attr.attributeName;
                    let existing = true;
                    
                    if (attr.calculation.startsWith('CAST')) {
                        const [, expr, sqlType] = attr.calculation.match(/^CAST\((.*?)\sAS\s(.*?)\)$/);
                        
                        // Check if the expression is just a simple column reference
                        const isSimpleColumnRef = /^[a-zA-Z0-9_.]+$/.test(expr);
                        
                        if (isSimpleColumnRef) {
                            // If it's a simple column reference, use it as the source
                            source = expr;
                            transform = '';
                            existing = true;
                        } else {
                            // If it's a more complex expression, treat it as a transformation
                            transform = expr;
                            source = '-';
                            existing = false;
                        }
                        
                        // Convert SQL type to custom type format
                        const typeInfo = convertSqlToCustomType(sqlType);
                        dataType = typeInfo.type;
                        dataLength = typeInfo.length;
                        dataPrecision = typeInfo.scale;

                    } else if (attr.calculation && attr.calculation !== attr.attributeName) {
                        // Check if calculation is just a simple column reference
                        const isSimpleColumnRef = /^[a-zA-Z0-9_.]+$/.test(attr.calculation);
                        
                        if (isSimpleColumnRef) {
                            // If it's a simple column reference, use it as the source
                            source = attr.calculation;
                            transform = '';
                            existing = true;
                        } else {
                            // If it's a more complex expression, treat it as a transformation
                            transform = attr.calculation;
                            source = '-';
                            existing = false;
                        }
                    }
                
                    // Create mapping object
                    const mapping = {
                        include: true,
                        source,
                        target: attr.attributeName,  // attributeName is always the target
                        dataType,
                        dataLength,
                        dataPrecision,
                        transform,
                        existing
                    };
                
                    return mapping;
                });
                
                            
                // Using a map to include the source node ID and type
                const sourceAlias = sanitizeNodeName(actionEntry.srcDataframe);
                const sourceNode = aliasMap[sourceAlias];
                if (sourceNode) {
                    node.data.props.sourceName = {
                        alias: sourceAlias,
                        id: sourceNode.id,
                        type: sourceNode.type
                    };

                    // Add input node information
                    addInputNode(node, sourceAlias);
                }

                break;
            }

            case 'LOAD': {
                nodeType = actionEntry.format?.toLowerCase() === 'sql' ? 'output-database' : 'output-file';
                node.type = nodeType;
                setDefaultProps(node, nodeType);
                node.data.props.description = actionEntry.name;
                node.data.props.dataBackbone = actionEntry.dataBackbone || '';

                if (nodeType === 'output-database') {
                    node.data.props.client = 'glue';
                    node.data.props.database = actionEntry.database;
                    node.data.props.targetTable = actionEntry.table;
                    node.data.props.truncate = sanitizeNodeName(actionEntry.dataAppend) === 'overwrite';

                    // Handle partition key mapping for database output - accept both 'partitionKey' and 'primaryPartitionKeys'
                    const dbPartitionKey = actionEntry.partitionKey || actionEntry.primaryPartitionKeys;
                    if (dbPartitionKey) {
                        node.data.props.partitionKey = processPartitionKeys(dbPartitionKey);
                    }

                    // Set alias based on output table
                    node.data.props.alias = sanitizeNodeName(node.data.props.targetTable);

                } else {
                    node.data.props.fileType = encodeFileType(lookupEnvVars(actionEntry.format, envVars));
                    node.data.props.fileTarget = actionEntry.dataS3Bucket ? 's3' : 'local';
                    node.data.props.s3BucketName = actionEntry.dataS3Bucket;
                    
                    const dataS3Prefix = lookupEnvVars(actionEntry.dataS3Prefix, envVars);

                    // Extract file name
                    const fileName = extractFileName(dataS3Prefix);

                    // Ensure S3 prefix does not include file name
                    node.data.props.s3FilePath = setEnvVars(extractS3Prefix(dataS3Prefix, fileName), envVars, actionEntry.dataS3Prefix);

                    // Set the file name, or derive if missing
                    if (fileName) {
                        node.data.props.fileName = setEnvVars(fileName, envVars, actionEntry.dataS3Prefix);
                    } else {
                        if (node.data.props.fileType) {
                            node.data.props.fileName = `${ actionEntry.dataframe }.${ node.data.props.fileType }`;
                        } else {
                            node.data.props.fileName = '';
                            node.data.props.validated = false;
                        }
                    }                  

                    // Set alias based on the file name
                    node.data.props.alias = 'load_' + (sanitizeNodeName(actionEntry.dataframe) || node.id);
                    node.data.props.database = actionEntry.database || null;
                    node.data.props.table = actionEntry.table || null;
                    node.data.props.format = actionEntry.format || null;
                }

                // Handle partition key mapping - accept both 'partitionKey' and 'primaryPartitionKeys'
                const partitionKey = actionEntry.partitionKey || actionEntry.primaryPartitionKeys;
                if (partitionKey) {
                    node.data.props.partitionKey = processPartitionKeys(partitionKey);
                }

                // Using a map to include the source node ID and type
                const sourceAlias = sanitizeNodeName(actionEntry.dataframe);
                const sourceNode = aliasMap[sourceAlias];
                if (sourceNode) {
                    node.data.props.sourceName = {
                        alias: sourceAlias,
                        id: sourceNode.id,
                        type: sourceNode.type
                    };

                    // Add input node information
                    addInputNode(node, sourceAlias);
                }
                break;
            }

            case 'PURGE': {
                nodeType = 'data-purge';
                node.type = nodeType;
                setDefaultProps(node, nodeType);
                node.data.props.description = actionEntry.name;

                // Sanitize name of target data frame
                const targetAlias = sanitizeNodeName(actionEntry.dataframe);

                // Use target to derive current node name
                node.data.props.alias = 'purge_' + targetAlias;

                // Using a map to include the target node ID and type
                const targetNode = aliasMap[targetAlias];
                if (targetNode) {
                    node.data.props.targetNode = {
                        alias: targetAlias,
                        id: targetNode.id,
                        type: targetNode.type
                    };

                    // Add input node information
                    addInputNode(node, targetAlias);
                }
                break;
            }

            case 'REPLICATE': {
                nodeType = 'replicate-file';
                node.type = nodeType;
                setDefaultProps(node, nodeType);
                node.data.props.description = actionEntry.name;
                node.data.props.alias = actionEntry.trgDataframe || node.id;

                // Map replication source and target info
                node.data.props.sourceS3BucketName = actionEntry.srcBucket;
                node.data.props.sourceS3FilePath = actionEntry.srcPrefix;
                node.data.props.targetS3BucketName = actionEntry.trgBucket;
                node.data.props.targetS3FilePath = actionEntry.trgPrefix;                    
                break;
            }

            case 'EXECUTE': {
                nodeType = 'invoke-service';
                node.type = nodeType;
                setDefaultProps(node, nodeType);
                node.data.props.description = actionEntry.name;

                if (actionEntry.trgDataframes && actionEntry.trgDataframes.length > 0) {
                    node.data.props.alias = sanitizeNodeName(actionEntry.trgDataframes[0]);    
                } else {
                    node.data.props.alias = sanitizeNodeName(actionEntry.customFunction) || node.id;
                }

                node.data.props.serviceType = 'function';
                node.data.props.functionType = 'python';
                node.data.props.functionName = actionEntry.customFunction;  
                
                // Add input nodes if present
                const srcDataframes = actionEntry.srcDataframes || [];
                for (const sdf of srcDataframes) {
                    addInputNode(node, sdf);
                }
                break;
            }

            default: {
                break;
            }
        }

        // Is this an include of a nested YAML?
        const include = actionEntry.include;
        if (include) {
            nodeType = 'invoke-service';
            node.type = nodeType;
            setDefaultProps(node, nodeType);

            const childYAMLPath = lookupEnvVars(include, envVars);
            node.data.props.serviceType = 'dataflow';
            node.data.props.dataFlowS3BucketName = setEnvVars(extractBucket(childYAMLPath), envVars, include);
            
            const childYAMLFilePath = extractFilePath(childYAMLPath);
            const childYAMLFileName = extractFileName(childYAMLPath);
            node.data.props.dataFlowS3FilePath = setEnvVars(childYAMLFilePath, envVars, include);

            const childYAMLShortName = path.parse(childYAMLFileName).name;
            node.data.props.alias = 'exec_' + (sanitizeNodeName(childYAMLShortName) || node.id);
            node.data.props.dataFlowName = childYAMLShortName;
        }

        // Only add if node values were populated
        if (node.type) {
            nodes.push(node);
            aliasMap[node.data.props.alias] = node;
        }
    }

    // Infer additional node inputs for nodes like include
    inferNodeInputs(nodes);

    return nodes;
}

/**
 * Sets default properties for a node based on its type.
 * @param {Object} node - The node to set properties for.
 * @param {string} type - The type of the node.
 */
function setDefaultProps(node, type) {
    node.data.props = { ...defaultProps[type] };
}

/**
 * Processes partition keys to handle multiple formats:
 * - Arrays: ["key1", "key2"] -> ["key1", "key2"]
 * - Comma-separated strings: "key1,key2" -> ["key1", "key2"]
 * - Bracket notation: "[key1, key2]" -> ["key1", "key2"]
 * - Single keys: "key1" -> "key1"
 * 
 * @param {string|Array} partitionKeys - The partition key(s) in various formats
 * @returns {string|Array} - Single string for one key, array for multiple keys
 */
function processPartitionKeys(partitionKeys) {
    if (!partitionKeys) return '';
    
    // If it's already an array, clean and return as array
    if (Array.isArray(partitionKeys)) {
        const cleanKeys = partitionKeys.map(key => key.toString().trim()).filter(key => key);
        return cleanKeys.length === 1 ? cleanKeys[0] : cleanKeys;
    }
    
    // Convert to string and handle string processing
    let keysStr = partitionKeys.toString().trim();
    
    // Remove square brackets if present
    if (keysStr.startsWith('[') && keysStr.endsWith(']')) {
        keysStr = keysStr.slice(1, -1);
    }
    
    // Split by comma, trim each key, and filter out empty strings
    const keys = keysStr.split(',').map(key => key.trim()).filter(key => key);
    
    // Return single string if only one key, array if multiple keys
    return keys.length === 1 ? keys[0] : keys;
}

/**
 * Sanitizes a string to be used as a node alias
 * Converts to lowercase, replaces spaces with underscores,
 * and removes any characters that don't match a-z0-9_
 * @param {string} name The name to sanitize
 * @returns {string} Sanitized name
 */
function sanitizeNodeName(name) {
    if (!name) return '';
    return name
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9_]/g, '');
}

/**
 * Parses a data backbone string into an object. Data backbone strings are colon-separated
 * key-value pairs where each pair can contain an equals sign for additional properties.
 * 
 * @param {string} dataBackbone - String in format "key1=value1:key2=value2"
 * @returns {Object} Parsed object where main keys are before colons and sub-properties are from equals signs
 */
function parseDataBackbone(dataBackbone) {
    if (!dataBackbone) return {};

    return dataBackbone.split(':').reduce((acc, pair) => {
        const [key, value] = pair.split('=');
        if (key && value) {
            acc[key.trim()] = value.trim();
        }
        return acc;
    }, {});
}

/**
 * Encodes the file type based on the input string.
 * Handles case-insensitive input and various format aliases.
 * @param {string} fileType - The decoded file type string.
 * @returns {string} - The encoded file type string.
 */
function encodeFileType(fileType) {
    fileType = (fileType || '').trim().toLowerCase();
    switch (fileType) {
        case 'csv':
        case 'comma':
        case 'delimited':
            return 'csv';
        case 'prq':
        case 'parquet':
        case 'pqt':
            return 'parquet';
        case 'jsn':
        case 'json':
            return 'json';
        case 'xml':
            return 'xml';
        case 'txt':
        case 'text':
            return 'txt';
        case 'xlsx':
        case 'excel':
            return 'xlsx';
        case 'docx':
        case 'word':
            return 'docx';
        case 'pdf':
            return 'pdf';
        default:
            return '';
    }
}

/**
 * Converts SQL data types (Hive SQL or AlaSQL) to custom data types.
 * Maps to: string, numeric, boolean, or date.
 * 
 * @param {string} sqlType - The SQL data type to convert
 * @returns {Object} Converted type information
 *    @returns {string} .type - The custom data type ('string', 'numeric', 'boolean', 'date')
 *    @returns {number} [.length] - Length for string types or precision for numeric types
 *    @returns {number} [.scale] - Scale for numeric types
 * @throws {Error} If SQL type is not supported
 */
function convertSqlToCustomType(sqlType) {
    if (!sqlType) throw new Error('SQL type is required');

    // Normalize input by trimming whitespace and converting to uppercase
    const cleanType = sqlType.trim().toUpperCase();
    
    // Extract base type and parameters
    const matches = cleanType.match(/([A-Z]+)(?:\(([^)]+)\))?/);
    if (!matches) throw new Error(`Invalid SQL type format: ${sqlType}`);
    
    const baseType = matches[1];
    const params = matches[2] ? matches[2].split(',').map(p => parseInt(p.trim())) : [];

    // String types
    if (['VARCHAR', 'CHAR', 'STRING', 'TEXT'].includes(baseType)) {
        return {
            type: 'string',
            length: params[0],
            scale: ''
        };
    }

    // Integer types (default scale to 0)
    if (['INT', 'INTEGER', 'BIGINT', 'SMALLINT', 'TINYINT'].includes(baseType)) {
        return {
            type: 'numeric',
            length: params[0],
            scale: 0
        };
    }

    // Floating point and decimal types
    if (['NUMERIC', 'DECIMAL', 'DOUBLE', 'FLOAT'].includes(baseType)) {
        return {
            type: 'numeric',
            length: params[0], // precision
            scale: params[1]   // scale
        };
    }

    // Boolean types
    if (['BOOLEAN', 'BOOL'].includes(baseType)) {
        return { type: 'boolean' };
    }

    // Date types
    if (['DATE', 'TIMESTAMP', 'DATETIME'].includes(baseType)) {
        return { type: 'date' };
    }

    throw new Error(`Unsupported SQL data type: ${sqlType}`);
}

/**
 * Format SQL query while preserving environment variables
 * @param {string} query SQL query with ${var} placeholders
 * @returns {string} Formatted SQL with preserved placeholders
 */
function formatSqlWithEnvVars(query) {    
    // Create a map to store env vars and their temporary replacements
    const envVarMap = new Map();
    let tempQuery = query;
    
    // Replace ${var} with temporary placeholders
    const envVarRegex = /\${[^}]+}/g;
    const matches = query.match(envVarRegex) || [];
    
    matches.forEach((match, index) => {
        const placeholder = `__ENV_VAR_${index}__`;
        envVarMap.set(placeholder, match);
        tempQuery = tempQuery.replace(match, placeholder);
    });

    // Format the SQL with placeholders
    let formattedQuery = format(tempQuery, {
        language: 'sql', // or your specific dialect
    });

    // Restore the environment variables
    envVarMap.forEach((envVar, placeholder) => {
        formattedQuery = formattedQuery.replace(placeholder, envVar);
    });

    return formattedQuery;
}

/**
 * Removes indentation from a multi-line string.
 * @param {string} text - The indented string.
 * @returns {string} - The unindented string.
 */
function removeIndent(text) {
    if (!text) return '';
    const lines = text.split('\n');
    let minIndent = Number.MAX_SAFE_INTEGER;
    lines.forEach(line => {
        if (line.trim()) {
            const indent = line.search(/\S/);
            if (indent < minIndent) minIndent = indent;
        }
    });
    return lines.map(line => line.substring(minIndent)).join('\n').trim();
}

/**
 * Extracts the bucket name from an S3 file location.
 * @param {string} dataFileLocation - The S3 file location string.
 * @returns {string} - The bucket name.
 */
function extractBucket(dataFileLocation) {
    if (!dataFileLocation) return '';
    const match = dataFileLocation.match(/^s3:\/\/([^\/]+)\//);
    return match ? match[1] : '';
}

/**
 * Extracts the file path from an S3 file location.
 * @param {string} dataFileLocation - The S3 file location string.
 * @returns {string} - The file path.
 */
function extractFilePath(dataFileLocation) {
    if (!dataFileLocation) return '';
    const match = dataFileLocation.match(/^s3:\/\/[^\/]+\/(.*)/);
    return match ? match[1] : dataFileLocation;
}

/**
 * Extracts the file name from a full S3 file location.
 * @param {string} dataFileLocation - The S3 file location string.
 * @returns {string} - The file name.
 */
function extractFileName(dataFileLocation) {
    if (!dataFileLocation) return '';
    const segments = dataFileLocation.split('/');
    if (segments.length > 1) {
        return segments[segments.length - 1];
    } else {
        return '';
    }
}

/**
 * Extracts the S3 prefix from a full S3 file location, excluding the file name.
 * @param {string} s3FilePath - The full S3 file location string.
 * @param {string} fileName - The file name extracted from the S3 file location.
 * @returns {string} - The S3 prefix excluding the file name.
 */
function extractS3Prefix(s3FilePath, fileName) {
    if (!s3FilePath || s3FilePath === fileName) return '';
    if (s3FilePath && !fileName) return s3FilePath;
    return s3FilePath.slice(0, s3FilePath.lastIndexOf('/' + fileName));
}

/**
 * Extracts boolean values for headers and inferschema from the file read options.
 * @param {string} fileReadOptions - The file read options string.
 * @returns {Array} - An array with header and inferschema boolean values.
 */
function extractOptions(fileReadOptions) {
    const parts = fileReadOptions.split(',');
    const header = parts.includes('header=true');
    const inferschema = parts.includes('inferschema=true');
    return [header, inferschema];
}

/**
 * Infers and sets input node connections for specified node types.
 * For target node types, connects them to their previous nodes.
 * For nodes following target node types, connects them to those nodes.
 * Prevents connections to input-type nodes.
 * 
 * @param {Array} nodes - Array of workflow nodes to process
 * @returns {Array} - Processed nodes with inferred input connections
 */
function inferNodeInputs(nodes) {
    // Define target node types - easily modifiable for future changes
    const targetTypes = ['replicate-file', 'invoke-service', 'data-purge'];
    
    // Define types that cannot have inputs
    const noInputTypes = ['input-file', 'input-database'];

    // Loop through nodes
    for (let i = 0; i < nodes.length; i++) {
        const curr = nodes[i];
        const prev = i > 0 ? nodes[i - 1] : null;
        
        // Initialize inputNodes if it doesn't exist
        if (!curr.data.inputNodes) {
            curr.data.inputNodes = [];
        }

        // Skip if no previous node or current node cannot have inputs
        if (!prev || noInputTypes.includes(curr.type)) continue;

        const isCurrentTargetType = targetTypes.includes(curr.type);
        const isPrevTargetType = targetTypes.includes(prev.type);
        const noInputNodes = curr.data.inputNodes.length === 0;

        // Connect nodes if either current or previous is a target type
        if (noInputNodes || isPrevTargetType || (isCurrentTargetType && noInputNodes)) {
            curr.data.inputNodes.push({
                title: prev.data.props.alias,
                value: {
                    id: prev.id,
                    alias: prev.data.props.alias,
                    type: prev.type
                }
            });
        }
    }

    return nodes;
}

/**
 * Takes an array of nodes and generates an array of edges based on the inputNodes
 * present in the node's data.
 * @param {Array} nodes - An array of node objects produced by convertYamlToJson.
 * @returns {Array} - An array of edge objects.
 */
function createEdgesFromNodes(nodes) {
    const edges = [];

    for (let i = 0; i < nodes.length; i++) {
        const targetNode = nodes[i];
        const inputNodes = targetNode.data.inputNodes || [];
        
        for (let j = 0; j < inputNodes.length; j++) {
            const input = inputNodes[j];
            const sourceNodeId = input.value.id;
            const targetNodeId = targetNode.id;

            edges.push({
                id: `vueflow__edge-${sourceNodeId}-${targetNodeId}`,
                type: 'default',
                source: sourceNodeId,
                target: targetNodeId,
                sourceHandle: null,
                targetHandle: null,
                data: {},
                label: ''
            });
        }
    }

    return edges;
}

module.exports = {
    yaml2json
};