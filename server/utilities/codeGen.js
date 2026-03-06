// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

// Import necessary modules
const path = require('path');
const yaml = require('js-yaml');
const { format } = require('sql-formatter');
const { generateProcessBPMN } = require('./bpmnGenerator');

// Import module for env var management
const { setEnvVars, lookupEnvVarsForNode } = require('./manageEnvVars.js');

// Import module to generate JavaScript code
const { genEventCode } = require('./jsOperations');
const { normalizeNodes } = require('./normalizeNodes.js');

// Import cloud platform file handler (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const { getObject } = require('../interfaces/CloudPlatform_Interface_FileHandler.js');

// Import interface to create SQL queries
const { createSQL_Merge, createSQL_DecisionTable, decodeDataType, createSQL_DataFilter } = require('./ansisqlOperations.js');;

/**
 * Generates code based on the provided code type, data flow name, and nodes.
 * @param {string} codeType - The type of code to generate (e.g., 'yaml').
 * @param {string} dataFlowName - The name of the data flow.
 * @param {Array<Object>} nodes - An array of sorted nodes.
 * @param {Object} envVars - Object containing environment variables key-value pairs
 * @returns {string} - The generated code as a string.
 * @throws {Error} - Throws an error if the code type is not supported.
 */
async function generateCode(codeType, projectName, projectVersion, dataFlowName, dataFlowDescription, nodes, edges = [], envVars = {}) {
    switch (codeType.toLowerCase()) {
        case 'json':
            return generateJSON(dataFlowName, dataFlowDescription, nodes, edges);
        case 'yml':
        case 'yaml':
            return generateYAML(projectName,dataFlowName, dataFlowDescription, nodes, edges, envVars, codeType);
        case 'pyspark':
            try {
                return await convertYamlToPyspark(generateYAML(projectName, dataFlowName, dataFlowDescription, nodes, edges, envVars, codeType), nodes, edges, projectName);
            } catch (error) {
                console.error('PySpark conversion error:', error.message);
                throw new Error('This flow is not compatible to export as PySpark, please consider other options.');
            }
        case 'js':
        case 'javascript':
            return genEventCode(projectName, projectVersion, dataFlowName, dataFlowDescription, nodes, edges);
        case 'nodesjson': {
            const normalizedNodes = await normalizeNodes(projectName, projectVersion, nodes, edges, envVars, 'pyspark');
            return normalizedNodes;
        }
        default:
            throw new Error(`Unsupported code type: ${ codeType }`);
    }
}

 /**
 * Gets the file extension for a given code type.
 *
 * @param {string} codeType - The type of code/language
 * @returns {string} The appropriate file extension (without the dot)
 */
 function getExtension(codeType) {
    const ct = (codeType || '').toLowerCase().trim();
    switch (ct) {
        case 'json':
            return 'json';
        case 'yaml':
            return 'yml';
        case 'javascript':
        case 'js':
        case 'node.js':
            return 'js';
        case 'pyspark':
        case 'python':
            return 'py';
        case 'nodesjson':
            return 'json';
        default:
            return ct;
    }
}

/**
 * Generates a JSON string representation of a data flow.
 * 
 * @param {string} dataFlowName - The name of the data flow
 * @param {string} dataFlowDescription - A description of the data flow
 * @param {Array} nodes - Array of node objects representing the flow's components
 * @param {Array} edges - Array of edge objects representing connections between nodes
 * @returns {string} A formatted JSON string containing the complete flow configuration
 */
function generateJSON(dataFlowName, dataFlowDescription, nodes, edges) {
    const flowJSON = { name: dataFlowName, description: dataFlowDescription, nodes, edges };
    return flowJSON;
}

/**
 * Maps a generic or SQL data type to a PySpark data type string.
 * Optionally returns precision if applicable.
 * @param {string} dataType - The input data type from transform node (e.g., 'string', 'integer', 'decimal')
 * @param {string} length - The input data length (e.g., '50' for varchar(50))
 * @param {string} precision - The input data precision (e.g., '10' for decimal(10,2))
 * @returns {string} - PySpark allowable data type string (e.g., 'StringType()', 'IntegerType()', 'DecimalType(10,2)')
 */
function getPySparkDataType(dataType, length, precision) {
    if (dataType === 'boolean') return 'BooleanType()';
    // will likely require enhanced casting using to_date and expected date format
    if (dataType === 'date') return 'DateType()'; // expects 'yyyy-MM-dd' format
    if (dataType === 'string') return 'StringType()';
    if (dataType === 'numeric') {
        if (length != '') {
            return 'DecimalType(' + length + ', ' + (precision === '' ? 0: precision) + ')';
        }
        return 'IntegerType()';
    }
    // Default fallback
    return 'StringType()';
}

/**
 * Takes a YAML string, parses it, and converts it to PySpark code.
 * @param {string} yamlString - The YAML string to process.
 * @param {Array} nodes - The nodes array for additional metadata.
 * @param {Array} edges - The edges array to embed in metadata comments.
 * @param {string} projectName - The project name.
 * @returns {string} - The generated PySpark code.
 */
async function convertYamlToPyspark(yamlString, nodes, edges, projectName) {
    let yamlContent = yaml.load(yamlString); // safeLoad deprecated, load is safe by default

    if (!yamlContent.actions || !Array.isArray(yamlContent.actions)) {
        throw new Error('Invalid YAML format: actions section is missing or is not an array.');
    }

    let pysparkCode = 'from pyspark.sql import SparkSession\nfrom pyspark.sql.functions import col, when, expr, lit\nfrom pyspark.sql.types import DecimalType, StringType, DateType, BooleanType, IntegerType\nimport boto3\nimport pandas as pd\nfrom pyspark.context import SparkContext\nfrom awsglue.context import GlueContext\n\n';
    pysparkCode += 'sc = SparkContext()\n';
    pysparkCode += 'glueContext = GlueContext(sc)\n';
    pysparkCode += 'spark = glueContext.spark_session\n\n';

    for (let i = 0; i < yamlContent.actions.length; i++) {
        const actionEntry = yamlContent.actions[i];

        // Is this a nested YAML reference?
        if (actionEntry.include) {
            console.warn(`Include not currently supported for PySpark generation: ${ JSON.stringify(actionEntry) }`);
            continue;
        }

        const action = actionEntry.action;

        switch (action) {
            case 'EXTRACT': {
                // Add description comment if available
                if (nodes[i].props.description) {
                    pysparkCode += `# ${nodes[i].props.description}\n`;
                }
                
                if (actionEntry.readFormat === 'SQL') {
                    // Add metadata comments for input-database nodes
                    if (nodes[i].type === 'input-database') {
                        if (nodes[i].props.dataBackbone) {
                            pysparkCode += `# Data Backbone: ${nodes[i].props.dataBackbone}\n`;
                        }
                        if (nodes[i].props.client) {
                            pysparkCode += `# Client: ${nodes[i].props.client}\n`;
                        }
                        if (nodes[i].props.connection) {
                            pysparkCode += `# Connection: ${nodes[i].props.connection}\n`;
                        }
                        if (nodes[i].props.database) {
                            pysparkCode += `# Database: ${nodes[i].props.database}\n`;
                        }
                        if (nodes[i].props.credentials) {
                            pysparkCode += `# Credentials: ${nodes[i].props.credentials}\n`;
                        }
                    }
                    pysparkCode += `${actionEntry.dataframe} = spark.sql("""\n${actionEntry.sql}\n""")\n\n`;
                } 
                else if (
                    actionEntry.readFormat === 'XLSX' ||
                    actionEntry.readFormat === 'XLSM' ||
                    actionEntry.readFormat.toLowerCase() === 'xlsx' ||
                    actionEntry.readFormat.toLowerCase() === 'xlsm'
                ) {
                    // Generate code to read Excel file using pandas and openpyxl, then convert to Spark DataFrame
                    const sheetName = actionEntry.excelSheetName ? `"${actionEntry.excelSheetName}"` : '0';
                    pysparkCode += `# Read Excel file (${actionEntry.readFormat}) using pandas and openpyxl\n`;
                    pysparkCode += `# Add openpyxl as additional_python_modules to the glue job\n`;
                    pysparkCode += `excel_df = pd.read_excel("${actionEntry.dataFileLocation}", sheet_name=${sheetName})\n`;
                    pysparkCode += `${actionEntry.dataframe} = spark.createDataFrame(excel_df)\n`;
                    pysparkCode += `${actionEntry.dataframe}.createOrReplaceTempView("${actionEntry.dataframe}")\n\n`;
                } else {
                    const fileType = encodeFileType(actionEntry.readFormat);
                    const options = extractOptions(actionEntry.fileReadOptions);
                    const optionsStr = options.map(opt => `${opt[0]}= '${opt[1]}'`).join(', ');
                    pysparkCode += `${actionEntry.dataframe} = spark.read.format("${fileType}").options(${optionsStr}).load("${actionEntry.dataFileLocation}")\n`;
                    pysparkCode += `${actionEntry.dataframe}.createOrReplaceTempView("${actionEntry.dataframe}")\n\n`;
                }
                break;
            }

            case 'TRANSFORM': {
                // Add description comment if available
                if (nodes[i].props.description) {
                    pysparkCode += `# ${nodes[i].props.description}\n`;
                }
                
                // list of columns that currently exist in data frame
                let existingCols = [];
                // new columns created during transformation
                let newCols = [];

                actionEntry.attributes.forEach((attr, j) => {
                    
                    const currentCol = nodes[i].props.columnMapping[j];

                    const calculation = attr.calculation.includes('CAST')
                        ? attr.calculation.match(/^CAST\((.*?)\sAS\s(.*?)\)$/)[1]
                        : attr.calculation;
                    
                    let pysparkType;
                    // Determine if column is existing or new and handle accordingly
                    if (currentCol.existing) {
                        // Existing column - apply transformation and cast if data type specified
                        if (currentCol.dataType) {
                            pysparkType = getPySparkDataType(currentCol.dataType, currentCol.dataLength, currentCol.dataPrecision);
                            existingCols.push(`col("${attr.attributeName}").alias("${calculation}").cast(${pysparkType})`);
                        } else {
                            existingCols.push(`col("${calculation}").alias("${attr.attributeName}")`);
                        }
                    } else {
                        // New column - use withColumn and lit for constant values
                        newCols.push(`"${attr.attributeName}": lit("${calculation.replace(/^['"]+|['"]+$/g, '')}")`);
                    }
                });

                pysparkCode += `${actionEntry.trgDataframe} = ${actionEntry.srcDataframe}.select(${existingCols.join(', ')})\n\n`;
                if (newCols.length > 0) {
                    pysparkCode += `${actionEntry.trgDataframe} = ${actionEntry.trgDataframe}.withColumns(\n\t{\n\t\t${newCols.join(',\n\t\t')}\n\t}\n)\n\n`;
                }
                pysparkCode += `${actionEntry.trgDataframe}.createOrReplaceTempView("${actionEntry.trgDataframe}")\n\n`;
                break;
            }

            case 'MERGE': {
                // Add description comment if available
                if (nodes[i].props.description) {
                    pysparkCode += `# ${nodes[i].props.description}\n`;
                }
                
                if (nodes[i].type === 'data-merge') {
                    const { leftInput, rightInput } = nodes[i].props;
                    
                    // Handle both object {id, alias, type} and string formats
                    const leftAlias = (typeof leftInput === 'object' && leftInput?.alias) 
                        ? leftInput.alias.trim().toLowerCase() 
                        : (typeof leftInput === 'string' ? leftInput.trim().toLowerCase() : '');
                    const rightAlias = (typeof rightInput === 'object' && rightInput?.alias) 
                        ? rightInput.alias.trim().toLowerCase() 
                        : (typeof rightInput === 'string' ? rightInput.trim().toLowerCase() : '');
                    
                    if (!leftAlias || !rightAlias) {
                        throw new Error('Invalid leftInput or rightInput in data-merge node. Must have alias property.');
                    }

                    // Create temporary view names by appending '_temp_view'
                    const leftTempViewName = `${leftAlias}_temp_view`;
                    const rightTempViewName = `${rightAlias}_temp_view`;

                    // Register the DataFrames as temporary views using Spark
                    pysparkCode += `# Create Temp Views to Merge Dataframes\n`;
                    pysparkCode += `${leftAlias}.createOrReplaceTempView("${leftTempViewName}")\n\n`;
                    pysparkCode += `${rightAlias}.createOrReplaceTempView("${rightTempViewName}")\n\n`;

                    // Replace the original DataFrame names in SQL with temporary view names
                    let modifiedSql = actionEntry.sql.replace(new RegExp(`\\b${leftAlias}\\b`, 'g'), leftTempViewName);
                    modifiedSql = modifiedSql.replace(new RegExp(`\\b${rightAlias}\\b`, 'g'), rightTempViewName);

                    // Execute the SQL query using the temporary views
                    pysparkCode += `# Merge Dataframes\n`;
                    pysparkCode += `${actionEntry.dataframe} = spark.sql("""\n${modifiedSql}\n""")\n\n`;
                    pysparkCode += `${actionEntry.dataframe}.createOrReplaceTempView("${actionEntry.dataframe}")\n\n`;
                
                } else {
                    //SQL Code 
                    pysparkCode += `# Run SQL query and assign results to dataframe\n`;
                    // pysparkCode += `${nodes[i].props.alias} = spark.sql("""\n${nodes[i].props.queryText}\n""")\n\n`;
                    pysparkCode += `${yamlContent.actions[i].dataframe} = spark.sql("""\n${yamlContent.actions[i].sql}\n""")\n\n`;
                    pysparkCode += `${yamlContent.actions[i].dataframe}.createOrReplaceTempView("${yamlContent.actions[i].dataframe}")\n\n`;
                }

                break;
            }

            case 'LOAD': {
                // Add description comment if available
                if (nodes[i].props.description) {
                    pysparkCode += `# ${nodes[i].props.description}\n`;
                }
                
                if (actionEntry.format === 'SQL') {
                    // Add metadata comments for output-database nodes
                    if (nodes[i].type === 'output-database') {
                        if (nodes[i].props.dataBackbone) {
                            pysparkCode += `# Data Backbone: ${nodes[i].props.dataBackbone}\n`;
                        }
                        if (nodes[i].props.client) {
                            pysparkCode += `# Client: ${nodes[i].props.client}\n`;
                        }
                        if (nodes[i].props.connection) {
                            pysparkCode += `# Connection: ${nodes[i].props.connection}\n`;
                        }
                        if (nodes[i].props.database) {
                            pysparkCode += `# Database: ${nodes[i].props.database}\n`;
                        }
                        if (nodes[i].props.credentials) {
                            pysparkCode += `# Credentials: ${nodes[i].props.credentials}\n`;
                        }
                    }
                    pysparkCode += `${actionEntry.dataframe}.write.format("jdbc").options(url="", dbtable="${actionEntry.table}").save()\n\n`;
                } else {
                    const fileType = encodeFileType(actionEntry.format);

                    // Remove File Target from File Output Node when using S3 as Spark does not have capability
                    // Keep code in place while file path is appended to dataS3Prefix
                    let s3PrefixWithoutExtension;
                    let partitionByClause = '';

                    if (actionEntry.partitionKey && actionEntry.partitionKey !== null) {
                        // Remove partition key from S3 prefix if it exists in the path
                        const partitionPattern = new RegExp(`${actionEntry.partitionKey}=[^/]+/`);
                        s3PrefixWithoutExtension = actionEntry.dataS3Prefix
                            .replace(partitionPattern, '')
                            .slice(0, actionEntry.dataS3Prefix.lastIndexOf('/') + 1);
                        
                        // Add partitionBy clause
                        partitionByClause = `.partitionBy("${actionEntry.partitionKey}")`;
                    } else {
                        s3PrefixWithoutExtension = actionEntry.dataS3Prefix.slice(0, actionEntry.dataS3Prefix.lastIndexOf('/') + 1);
                    }

                    pysparkCode += `${actionEntry.dataframe}.write.mode('overwrite')${partitionByClause}.format("${fileType}").save("s3://${actionEntry.dataS3Bucket}${s3PrefixWithoutExtension}")\n\n`;

                }
                break;
            }

           case 'PURGE': {
                // Add alias comment to help parser identify this purge node
                if (nodes[i].props.alias) {
                    pysparkCode += `# Purge: ${nodes[i].props.alias}\n`;
                }
                if (nodes[i].props.description) {
                    pysparkCode += `# ${nodes[i].props.description}\n`;
                }
                pysparkCode += `${actionEntry.dataframe}.unpersist()\n\n`;
                break;
            }

            case 'REPLICATE': {
                pysparkCode += `s3 = boto3.client('s3')\n\n`;
                const srcBucket = actionEntry.srcBucket;
                const srcPrefix = actionEntry.srcPrefix;
                const trgBucket = actionEntry.trgBucket;
                const trgPrefix = actionEntry.trgPrefix;

                pysparkCode += `# Replicate File from Source to Target S3\n`;

                pysparkCode += `copy_source = {\n`;
                pysparkCode += `    'Bucket': '${srcBucket}',\n`;
                pysparkCode += `    'Key': '${srcPrefix}'\n`;
                pysparkCode += `}\n`;
                pysparkCode += `s3.copy_object(\n`;
                pysparkCode += `    CopySource=copy_source,\n`;
                pysparkCode += `    Bucket='${trgBucket}',\n`;
                pysparkCode += `    Key='${trgPrefix}'\n`;
                pysparkCode += `)\n`;
                
                break;
            }

            case 'EXECUTE': {
                try {
                    const customFunctionCode = await getCustomFunctionCodeFromS3(nodes[i].props.functionType, nodes[i].props.functionName, projectName);

                    const defLine = customFunctionCode
                        .split('\n')
                        .map(line => line.trim())
                        .find(line => line.startsWith('def '));
                    const definitionLine = defLine ? defLine.replace(':', '').replace('def ', '') : null;

                    pysparkCode += `# Execute Custom Function: ${nodes[i].props.functionName}\n`;
                    pysparkCode += `${customFunctionCode}\n`;

                    const sourceDataframes = actionEntry.srcDataframes; // e.g., ['sql_query', 'filter_data']
                    
                    pysparkCode += `# Source DataFrames:\n`;
                    pysparkCode += `dataframes = {${Object.entries(sourceDataframes).map(([key, val]) => `'${val}': ${val}`).join(', ')}}\n\n`;

                    // Will there ever be multiple target data frames?
                    pysparkCode += `${actionEntry.trgDataframes[0]} = ${definitionLine}`;
                    pysparkCode += `\n\n`;

                } catch (err) {
                    console.error('Error fetching custom function from S3:', err);
                }
                break;
            }

            default: {
                throw new Error(`Unsupported action: ${action}`);
            }
        }
    }

    // Add metadata comments at the end for import reconstruction
    pysparkCode += '\n# === FLOW METADATA (DO NOT REMOVE) ===\n';
    pysparkCode += '# This metadata is used to reconstruct the flow when importing this file\n';
    
    // Create node alias to ID mapping
    const nodeMapping = {};
    nodes.forEach(node => {
        if (node.props.alias) {
            nodeMapping[node.props.alias] = {
                id: node.id,
                type: node.type
            };
        }
    });
    
    pysparkCode += `# NODE_MAPPING: ${JSON.stringify(nodeMapping)}\n`;
    pysparkCode += `# EDGES: ${JSON.stringify(edges)}\n`;
    pysparkCode += '# === END FLOW METADATA ===\n';

    return pysparkCode;
}
/**
 * 
 * Fetches custom function code from S3 based on function type, name, and project.
 * @param {string} functionType - The type of the function (e.g., 'python', 'javascript').
 * @param {string} functionName - The name of the function.
 * @param {string} projectName - The name of the project the function belongs to.
 * @return {string|null} - The function code as a string, or null if not found.
 */
async function getCustomFunctionCodeFromS3(functionType, functionName, projectName) {
    // These should match your environment/config
    const BUCKET_NAME = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
    const FUNCTIONS_PREFIX = process.env.EXEC_PYSPARK_S3_PREFIX_FUNCS;

    // Get file extension for the function type
    const extensionMap = {
        python: '.py',
        javascript: '.js',
        java: '.java',
        sql: '.sql'
    };
    const extension = extensionMap[functionType.toLowerCase()] || '.txt';

    // Build the S3 path
    const fullPath = `${FUNCTIONS_PREFIX}/${projectName}/${functionName}${extension}`;

    // Fetch the code from S3
    try {
        const code = await getObject(null, BUCKET_NAME, fullPath, true);
        return code; // This is the function code as a string
    } catch (err) {
        console.error('Error fetching custom function from S3:', err);
        return null;
    }
}


/**
 * Encodes the file type based on the input string.
 * @param {string} fileType - The decoded file type string.
 * @returns {string} - The encoded file type string.
 */
function encodeFileType(fileType) {
    fileType = (fileType || '').trim().toLowerCase();
    switch (fileType) {
        case 'csv':
            return 'csv';
        case 'prq':
        case 'parquet':
            return 'parquet';
        case 'jsn':
        case 'json':
            return 'json';
        case 'xml':
            return 'xml';
        default:
            return fileType;
    }
}

/**
 * Extracts options from the file read options string.
 * @param {string} fileReadOptions - The file read options string.
 * @returns {Array} - An array of option tuples [key, value].
 */
function extractOptions(fileReadOptions) {
    const options = [];
    const parts = fileReadOptions.split(',');
    for (const part of parts) {
        const [key, value] = part.split('=');
        options.push([key.trim(), value.trim()]);
    }
    return options;
}


/**
 * Generates PySpark based on the provided YAML.
 * @param {string} yaml - A string containing YAML.
 */
function generatePySpark(yamlString) {
    const yamlData = yaml.load(yamlString); // safeLoad deprecated, load is safe by default
    let inputBucketPath = "your_input_bucket_path_here";
    let outputBucketPath = "your_output_bucket_path_here";

    // Add the initialization of S3 bucket path variables
    let pysparkCode = `inputBucketPath = "${inputBucketPath}"\noutputBucketPath = "${outputBucketPath}"\n\n`;    
    pysparkCode += `from pyspark.sql import SparkSession\nfrom pyspark.sql.functions import col, when, expr\n\n# Initialize Spark Session\nspark = SparkSession.builder.appName("flow3").getOrCreate()\n\n`;

    // Generate PySpark code based on actions
    for (const action of yamlData.actions) {
        switch (action.action) {
            case "EXTRACT": {
                // Replace the placeholder with the variable 'inputBucketPath'
                let dataFileLocation = action.dataFileLocation.replace('${ s3_path }', '"+inputBucketPath+"');
                let optionsString = action.fileReadOptions.split(',').reduce((options, option) => {
                    let [key, value] = option.split('=');
                    options += `${key}='${value}', `;
                    return options;
                }, '').slice(0, -2); // Trim the last comma and space

                pysparkCode += `# Reading the ${action.readFormat.toUpperCase()} file\n${action.dataframe} = spark.read.options(${optionsString})\\\n  .csv(f"{inputBucketPath}/${dataFileLocation}")\n\n`;
                break;
            }
            case "TRANSFORM": {
                // Handle the TRANSFORM action to apply transformation expressions
                pysparkCode += `# Transformation for ${action.srcDataframe} dataframe\n${action.trgDataframe} = ${action.srcDataframe}.select(\n`;
                action.attributes.forEach(attr => {
                    let calculation = convertCalculationToPySpark(attr.calculation);
                    pysparkCode += `    ${calculation}.alias("${attr.attributeName}"),\n`;
                });
                pysparkCode = pysparkCode.trimEnd().slice(0, -1); // Remove last comma
                pysparkCode += `)\n\n`;
                break;
            }
            case "MERGE": {
                // Attempting to extract DataFrame names and join conditions from the SQL statement
                const sqlStatement = action.sql;
                const fromRegex = /FROM (\w+)/;
                const joinRegex = /JOIN (\w+)/;
                const onRegex = /ON (\w+\.\w+) = (\w+\.\w+)/;

                const fromMatch = sqlStatement.match(fromRegex);
                const joinMatch = sqlStatement.match(joinRegex);
                const onMatch = sqlStatement.match(onRegex);

                if (fromMatch && joinMatch && onMatch) {
                    const srcDataFrame = fromMatch[1];
                    const trgDataFrame = joinMatch[1];
                    const joinCondition = `${onMatch[1]} == ${onMatch[2]}`;

                    pysparkCode += `# Merge (Join) Action extracted from SQL\n${action.dataframe} = ${srcDataFrame}.join(${trgDataFrame}, ${joinCondition}, "inner")\n\n`;
                } else {
                    console.error('Could not extract necessary information for MERGE action from SQL statement.');
                }
                break;
            }
            case "LOAD": {
                // Adjust the LOAD section to use 'outputBucketPath' variable
                let loadPath = action.dataS3Bucket.replace('${ destination_bucket }', '"+outputBucketPath+"') + '/' + action.dataS3Prefix.replace('${ destination_prefix }', '');
                const format = action.format.toLowerCase();
                pysparkCode += `# Writing the result to ${loadPath}\n${action.dataframe}.repartition(${action.noOfPartFiles}).write.format("${format}")`;
                if (format === 'csv') {
                    pysparkCode += `.option("header", "true")`;
                }
                pysparkCode += `.option("compression", "${action.compression}")\\\n  .save(f"{outputBucketPath}/${loadPath}")\n\n`;
                break;
            }
        }
    }

    return pysparkCode;
}

/**
 * Converts SQL-like transformation expressions into PySpark syntax.
 * @param {String} calculation - The SQL-like transformation expression.
 * @returns {String} The PySpark transformation expression.
 */
function convertCalculationToPySpark(calculation) {
    // Convert CAST expressions to PySpark's .cast() method, ensuring column references are correctly quoted
    calculation = calculation.replace(/CAST\(([^)]+)\)/g, (match, p1) => {
        const parts = p1.split(' AS ');
        const columnName = parts[0].trim();
        const dataType = parts[1].trim();
        // Ensure column names are in quotes for PySpark
        return `col("${columnName}").cast("${dataType}")`;
    });

    // Handle CASE WHEN THEN ELSE END expressions, quoting column references
    calculation = calculation.replace(/CASE WHEN (.+?) THEN (.+?) ELSE (.+?) END/g, (match, condition, truePart, falsePart) => {
        // Here we assume condition, truePart, and falsePart are simple enough to be used directly.
        // For complex expressions, additional parsing and handling would be required.
        return `when(${condition}, ${truePart}).otherwise(${falsePart})`;
    });

    return calculation;
}

/**
 * Parses file read options from a string into an object.
 * @param {String} fileReadOptions - The file read options in string format.
 * @returns {Object} The file read options as an object.
 */
function parseOptions(fileReadOptions) {
    const options = {};
    fileReadOptions.split(',').forEach(option => {
        const [key, value] = option.split('=');
        options[key.trim()] = value.trim();
    });
    return options;
}

/**
 * Generates YAML data based on the provided data flow name and sorted nodes.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {Array<Object>} nodes - An array of sorted nodes.
 * @returns {string} - A string containing the generated YAML data.
 */
function generateYAML(projectName, dataFlowName, dataFlowDescription, nodes, edges = [], envVars, codeType) {
    // let yamlData = `#--------------------\n`;
    // yamlData += `# Name: ${ dataFlowName }\n`;
    // yamlData += `# Description: ${ dataFlowDescription }\n`;
    // yamlData += `#--------------------\n\n`;
    let yamlData = 'actions:\n';
    
    for (const node of nodes) {
        const isValidated = node.props.validated;
        if (isValidated) {
            yamlData += getProperties(node, nodes, edges, envVars, codeType) + '\n';
        } else {
            yamlData += `  # Properties must be populated for node: ${ node.props.alias || node.id }\n`;
        }
    }

    yamlData += 'globalConfigurationsLookup: global.json\n';
    return yamlData;
}

/**
 * Retrieves properties of a node in YAML format.
 * @param {Object} node - The node to process.
 * @returns {string} - A string containing the YAML properties.
 */
function getProperties(node, nodes = [], edges = [], envVars, codeType) {
    // Helper function to properly quote YAML string values
    const quoteYamlString = (value) => {
        // Convert to string if not already
        const str = String(value);
        
        // Check if the string contains special YAML characters that require quoting
        // Colons, hash symbols, quotes, brackets, braces, asterisks, ampersands, pipes, greater-than, etc.
        const needsQuoting = /[:#@`"'\[\]{}*&|>%]/.test(str) || 
                            str.startsWith('-') || 
                            str.startsWith('?') ||
                            str.trim() !== str; // Has leading/trailing spaces
        
        if (needsQuoting) {
            // Escape any double quotes in the string and wrap in double quotes
            return `"${str.replace(/"/g, '\\"')}"`;
        }
        
        return str;
    };

    // Helper function to add non-blank values
    const addIfExists = (key, value, isMultiline = false) => {
        if (value != null && value !== '' && value !== 'N/A') {
            // For multiline values (like SQL), don't quote - they're already properly indented
            if (isMultiline) {
                return `    ${key}: ${value}\n`;
            }
            // Quote string values, but not numbers or booleans
            const quotedValue = (typeof value === 'string') ? quoteYamlString(value) : value;
            return `    ${key}: ${quotedValue}\n`;
        }
        return '';
    };

    // Helper function to format partition keys as YAML array
    const addSecondaryPartitionKeysAsArray = (partitionKeys) => {
        if (!partitionKeys) return '';
        
        // Convert to array if not already
        let keys;
        if (Array.isArray(partitionKeys)) {
            keys = partitionKeys;
        } else if (typeof partitionKeys === 'string') {
            // Handle comma-separated string
            keys = partitionKeys.split(',').map(key => key.trim()).filter(key => key);
        } else {
            keys = [partitionKeys.toString()];
        }
        
        if (keys.length === 0) return '';
        
        // Always format as YAML array, even for single key
        if (keys.length === 1) {
            return `    secondaryPartitionKeys: [${keys[0]}]\n`;
        } else {
            const keyList = keys.map(key => key).join(', ');
            return `    secondaryPartitionKeys: [${keyList}]\n`;
        }
    };

    const addPartitionKeysAsArray = (partitionKeys) => {
        if (!partitionKeys) return '';
        
        // Convert to array if not already
        let keys;
        if (Array.isArray(partitionKeys)) {
            keys = partitionKeys;
        } else if (typeof partitionKeys === 'string') {
            // Handle comma-separated string
            keys = partitionKeys.split(',').map(key => key.trim()).filter(key => key);
        } else {
            keys = [partitionKeys.toString()];
        }
        
        if (keys.length === 0) return '';
        
        // Always format as YAML array, even for single key
        if (keys.length === 1) {
            return `    primaryPartitionKeys: [${keys[0]}]\n`;
        } else {
            const keyList = keys.map(key => key).join(', ');
            return `    primaryPartitionKeys: [${keyList}]\n`;
        }
    };

    // Lookup environment variable references in props if PySpark code is being generated
    if (codeType.toLowerCase() === 'pyspark') {
        lookupEnvVarsForNode(node, envVars);
    }

    let yamlData = '';
    switch (node.type) {
        case 'input-file': {
            yamlData += '  - action: EXTRACT\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('dataBackbone', node.props.dataBackbone);
            yamlData += addIfExists('readFormat', decodeFileType(node.props.fileType));
            yamlData += addIfExists('excelSheetName', node.props.excelSheetName);

            
            if (node.props.fileSource === 's3') {
                const dataFileLocation = path.posix.join(node.props.s3BucketName, node.props.s3FilePath);
                yamlData += addIfExists('dataFileLocation', `s3://${dataFileLocation}`);
            } else {
                yamlData += addIfExists('dataFileLocation', node.props.fileName);
            }
            
            // Only add fileReadOptions for CSV and delimited files
            if (node.props.fileType === 'csv' || node.props.fileType === 'delimited') {
                yamlData += addIfExists('fileReadOptions', `header=${node.props.fileHasHeaders === 'yes'},inferSchema=${node.props.fileHasHeaders !== 'yes'}`);
            }
            break;
        }
        case 'input-database': {
            yamlData += '  - action: EXTRACT\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('readFormat', 'SQL');
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('dataBackbone', node.props.dataBackbone);
            yamlData += addIfExists('sql', indentText(node.props.queryText, 8), true);
            break;
        }
        case 'data-transform': {
            yamlData += '  - action: TRANSFORM\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += '    attributes:\n';
            for (const cm of node.props.columnMapping) {
                if (cm.include) {
                    yamlData += `      - attributeName: ${cm.target || cm.source}\n`;

                    // Construct the transform for this column
                    let transform = cm.transform ? cm.transform : (cm.existing ? cm.source : '');
                    if (transform) {
                        if (cm.dataType) {
                            const sqlDataType = decodeDataType(cm.dataType);
                            transform = `CAST(${transform} AS ${sqlDataType})`;
                        }
                        yamlData += `        calculation: ${transform}\n`;
                    }
                }
            }
            yamlData += addIfExists('srcDataframe', sanitize(node.props.sourceName.alias));
            yamlData += addIfExists('trgDataframe', sanitize(node.props.alias));
            break;
        }
        case 'sql-query': {
            yamlData += '  - action: MERGE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('readFormat', 'SQL');
            yamlData += addIfExists('sql', indentText(node.props.queryText, 8), true);
            break;
        }
        case 'data-merge': {
            yamlData += '  - action: MERGE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('readFormat', 'SQL');
            yamlData += addIfExists('sql', indentText(createSQL_Merge(node), 8), true);
            break;
        }
        case 'decision-table': {
            yamlData += '  - action: MERGE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('readFormat', 'SQL');
            yamlData += addIfExists('sql', indentText(format(createSQL_DecisionTable(node)), 8), true);
            break;
        }
        case 'data-filter': {
            yamlData += '  - action: MERGE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('readFormat', 'SQL');
            yamlData += addIfExists('sql', indentText(createSQL_DataFilter(node), 8), true);
            break;
        }
        case 'sql-union': {
            // Build UNION query from connected input nodes
            const unionType = node.props.unionType || 'UNION ALL';
            const inputEdges = edges.filter(e => e.target === node.id);
            const inputAliases = inputEdges.map(e => {
                const sourceNode = nodes.find(n => n.id === e.source);
                return sourceNode?.props?.alias;
            }).filter(Boolean);
            const unionSQL = inputAliases.map(alias => `SELECT * FROM ${alias}`).join(` ${unionType} `);

            yamlData += '  - action: MERGE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.alias));
            yamlData += addIfExists('readFormat', 'SQL');
            yamlData += addIfExists('sql', indentText(unionSQL, 8), true);
            break;
        }
        case 'output-file': {
            yamlData += '  - action: LOAD\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.sourceName?.alias || ''));
            yamlData += addIfExists('dataBackbone', node.props.dataBackbone);
            yamlData += addIfExists('dataS3Bucket', setEnvVars(node.props.s3BucketName, envVars));
            
            if (node.props.fileTarget === 's3') {
                // S3 prefix should only be the directory path, not include filename or partition key
                yamlData += addIfExists('dataS3Prefix', setEnvVars(node.props.fileName ? path.posix.join(node.props.s3FilePath, node.props.fileName) : node.props.s3FilePath, envVars));
            } else {
                yamlData += addIfExists('dataS3Prefix', node.props.fileName);
            }
            
            yamlData += addIfExists('format', decodeFileType(node.props.fileType));
            yamlData += addIfExists('excelSheetName', node.props.excelSheetName);
            yamlData += addPartitionKeysAsArray(node.props.partitionKey);
            yamlData += addSecondaryPartitionKeysAsArray(node.props.secondaryPartitionKeys);
            yamlData += addIfExists('noOfPartFiles', '1');
            yamlData += addIfExists('compression', 'snappy');
            yamlData += addIfExists('dropPrimaryPartition', 'y');
            yamlData += addIfExists('dropHivePartition', 'Y');
            
            break;
        }
        case 'output-database': {
            yamlData += '  - action: LOAD\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('dataframe', sanitize(node.props.sourceName?.alias));
            yamlData += addIfExists('dataBackbone', node.props.dataBackbone);
            yamlData += addIfExists('format', 'SQL');
            yamlData += addIfExists('client', node.props.client);
            yamlData += addIfExists('database', node.props.database || node.props.connection);
            yamlData += addIfExists('table', node.props.targetTable);
            yamlData += addIfExists('dataAppend', node.props.truncate ? 'overwrite' : '');

            yamlData += addPartitionKeysAsArray(node.props.partitionKey);
            yamlData += addIfExists('secondaryPartitionKeys', '');
            yamlData += addIfExists('dropPrimaryPartition', 'y');
            yamlData += addIfExists('dropHivePartition', 'Y');
            break;
        }
        case 'invoke-service': {
            const serviceType = node.props.serviceType;
            
            if (serviceType === 'dataflow') {
                const s3BucketName = node.props.dataFlowS3BucketName;
                const s3FilePath = node.props.dataFlowS3FilePath;
                const includePath = setEnvVars('s3://' + path.posix.join(s3BucketName, s3FilePath), envVars);
                yamlData += `  - include: ${includePath}\n`;
                break;
            
            } else if (serviceType === 'function') {
                yamlData += '  - action: EXECUTE\n';
                yamlData += addIfExists('name', node.props.name || node.props.description);
                yamlData += addIfExists('customFunction', node.props.functionName);
                yamlData += addIfExists('projectName', node.props.projectName);


                const inboundNodeIds = new Set(edges
                    .filter((x) => x.target === node.id)
                    .map((x) => x.source));
                
                const inboundNodeNames = nodes
                    .filter((x) => inboundNodeIds.has(x.id) && x.props.alias)
                    .map((x) => x.props.alias);

                yamlData += '    srcDataframes:\n';
                for (const inn of inboundNodeNames) {
                    yamlData += `      - ${inn}\n`;
                }

                yamlData += '    trgDataframes:\n';
                yamlData += `      - ${node.props.alias}\n`;
                break;
            
            } else {
                return '  # Unknown Action Type\n';
            }
        }
        case 'data-purge': {
            yamlData += '  - action: PURGE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            
            // Trace through chain of data-purge nodes to find actual dataframe
            let targetAlias = node.props.targetNode?.alias;
            let targetId = node.props.targetNode?.id;
            let targetNode = nodes.find(n => n.id === targetId);
            
            // Follow chain until we find a non-purge node
            while (targetNode && targetNode.type === 'data-purge') {
                targetAlias = targetNode.props.targetNode?.alias;
                targetId = targetNode.props.targetNode?.id;
                targetNode = nodes.find(n => n.id === targetId);
            }
            
            yamlData += addIfExists('dataframe', sanitize(targetAlias));
            break;
        }
        case 'replicate-file': {
            yamlData += '  - action: REPLICATE\n';
            yamlData += addIfExists('name', node.props.name || node.props.description);
            yamlData += addIfExists('trgDataframe', node.props.alias);
            yamlData += addIfExists('srcBucket', setEnvVars(node.props.sourceS3BucketName, envVars));
            yamlData += addIfExists('srcPrefix', setEnvVars(node.props.sourceS3FilePath, envVars));
            yamlData += addIfExists('trgBucket', setEnvVars(node.props.targetS3BucketName, envVars));
            yamlData += addIfExists('trgPrefix', setEnvVars(node.props.targetS3FilePath, envVars));
            break;
        }
        default: {
            return '  # Unknown Action Type\n';
        }
    }
    return yamlData;
}

/**
 * Decode file type based on the input string.
 * 
 * @param {string} fileType - The string representation of the file type.
 * @returns {string} - The decoded file type string in upper case or specific abbreviations.
 */
function decodeFileType(fileType) {
    fileType = (fileType || '').trim().toLowerCase();
    switch (fileType) {
        case 'csv':
            return 'csv';
        case 'parquet':
            return 'prq';
        case 'json':
            return 'jsn';
        case 'xml':
            return 'xml';
        case 'xlsx':
            return 'xlsx';
        default:
            return fileType.toUpperCase();
    }
}

/**
 * Sanitizes a given value by converting it to a string, trimming it, 
 * converting to lowercase, replacing spaces with underscores, 
 * and removing non-alphanumeric characters.
 *
 * @param {*} value - The input value to sanitize.
 * @returns {string} - The sanitized string.
 */
function sanitize(value) {
    const sanitizedString = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_')          // Replace spaces with underscores
        .replace(/[^a-z0-9_]/g, '');  // Remove non-alphanumeric characters except underscores
    return sanitizedString;
}

/**
 * Indent text by adding a specified number of spaces before each new line character.
 * Defaults the text to an empty string if null and trims the text.
 *
 * @param {string} text - The input string to indent. Defaults to an empty string if null.
 * @param {number} numSpaces - The number of spaces to add before each new line character.
 * @returns {string} - The indented and trimmed string.
 */
function indentText(text, numSpaces) {
    if (text == null) {
        text = ''; // Default to empty string if null
    }
    text = text.trim(); // Trim whitespace from the beginning and end

    // Create a string of spaces based on the numSpaces parameter
    const spaces = ' '.repeat(numSpaces);
    
    // Use replaceAll to insert spaces before each new line character
    return text.replaceAll('\n', `\n${spaces}`);
}

async function generateBPMN(nodes) {
    let decisionTableNodes = nodes.filter(node => {return node.type == 'decision-table'});

    decisionTableNodes.map(x => {
        let process = nodes.find(node => {return node.type == 'process' && x.props.processId == node.id });
        x['processName'] = process.props.alias;
    })

    let filteredNodes = [];

    let processNodes = nodes.filter(node => { return node.type == 'process' })
    processNodes.forEach(process => {
        let processGroups = decisionTableNodes.filter(node => { return node.props.processId == process.id })
        processGroups.map(pro => {
            let rule = pro.props.decisionTable;
            rule.actions.map(action => {
                return action['action'] = `[${action.entity}.${action.attribute}]`
            })
            rule.conditions.map(cond => {
                return cond['condition'] = `[${cond.entity}.${cond.attribute}]`
            })
            pro.props.decisionTable = rule;
        });
        let returnObj = {
            processName: process.props.alias,
            ruleGroups: processGroups
        }
        filteredNodes.push(returnObj)
    })

    const bpmnContent = await generateProcessBPMN(filteredNodes);
    
}

module.exports = {
    generateCode,
    getExtension,
    generateBPMN
};