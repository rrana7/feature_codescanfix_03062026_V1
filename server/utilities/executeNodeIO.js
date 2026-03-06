// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const fs = require('fs');


// Import custom code library functions
const dnc = require('./databaseNodeConnector.js');
const { getHeaders } = require('./dataHelperFunctions.js');

// Import MongoDB interface for Credentials
const cdb = require('../interfaces/MongoDB_Interface_Credentials.js');

// Import interface to handle files
const lifh = require('../interfaces/Local_Interface_FileHandler.js');

// Import cloud platform file handler (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const cloudFileHandler = require('../interfaces/CloudPlatform_Interface_FileHandler.js');

// Import AWS cross-account role utility
const { getS3Credentials } = require('./awsCrossAccountRole.js');

// Import AWS Athena interface for interacting with Glue DBs
const gldb = require('../interfaces/AWS_Athena_Interface_GlueDBs.js');

// Import cloud platform file store interface (auto-selects AWS/Azure/Local based on STORAGE_PROVIDER env)
const fileStore = require('../interfaces/CloudPlatform_Interface_FileStore.js');

// Import utility to handle files
const fp = require('../utilities/fileParser.js');


/**
 * Executes an input-file node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @returns {Object} - An object with nodeId, alias, and data populated from node properties.
 */
async function executeInputFileNode(projectName, projectVersion, dataFlowName, node) {
    const fileType = node.props.fileType;
    const fileDelimiter = node.props.fileDelimiter || ',';
    const fileHasHeaders = node.props.fileHasHeaders === 'yes';
    const fileSource = node.props.fileSource;
    const fileRowLimit = Number(node.props.fileRowLimit) || 0;
    let combinedData = [];
    
    // For spark/lambda execution, convert local file operations to S3 paths
    const isSparkExecution = node.executionEngine === 'pyspark-lambda' || node.executionEngine === 'pyspark-glue';
    if (isSparkExecution && (!fileSource || fileSource === 'local')) {
        // Construct S3 path for the uploaded local file
        const fileName = node.props.fileName;
        const s3BasePath = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
        const s3Prefix = process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA;
        const s3FilePath = `s3://${s3BasePath}/${s3Prefix}/${projectName}/${projectVersion}/${dataFlowName}/${node.id}/${fileName}`;
        
        // Return spark-compatible node structure
        return {
            nodeId: node.id,
            alias: node.props.alias,
            data: [], // Spark will handle actual data loading
            headers: [],
            sparkFilePath: s3FilePath
        };
    }

    if (fileSource === 's3') {
        // Get S3 credentials
        let credentials = {};
        if (node.props.s3Credentials) {
            try {
                credentials = await cdb.readCredential('aws', node.props.s3Credentials);
            } catch (error) {
                console.error(error);
                throw new Error(`[Node Execution Error] Failed to retrieve credentials for S3`);
            }
        }

        // Get cross-account role credentials if specified
        const crossAccountRoleArn = node.props.crossAccountRoleArn;
        let s3Credentials = credentials.data;
        if (crossAccountRoleArn) {
            try {
                s3Credentials = await getS3Credentials(credentials.data, crossAccountRoleArn);
            } catch (error) {
                console.error(error);
                throw new Error(`[Node Execution Error] Failed to assume cross-account role: ${error.message}`);
            }
        }

        const bucketName = node.props.s3BucketName || '';
        const filePath = node.props.s3FilePath || '';
        const sheetName = node.props.excelSheetName || '';
        const tableIndex = parseInt(node.props.documentTableIndex) || 0;

        try {
            // File extensions to read
            const fileExt = `.${ fileType.trim().toLowerCase() }`;
            
            // Get list of files in the cloud storage path
            const objectKeys = (await cloudFileHandler.listObjects(s3Credentials, bucketName, filePath))
                .filter((x) => path.extname(x).toLowerCase() === fileExt);
            
            if (!objectKeys.length) {
                throw new Error(`No files found in S3 path: ${filePath}`);
            }

            // Process each file until row limit is reached (if specified)
            for (const objectKey of objectKeys) {
                // Skip if it's a directory marker
                if (objectKey.endsWith('/')) continue;

                // Extract attributes from the object key path
                const pathAttributes = extractPathAttributes(objectKey);

                const fileBuffer = await cloudFileHandler.getObject(s3Credentials, bucketName, objectKey);
                let fileContent = await fp.parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex);

                // Normalize JSON data to always be an array
                if (fileType === 'json' && fileContent && !Array.isArray(fileContent)) {
                    fileContent = [fileContent];
                }

                // If not first file and has headers, remove header row to avoid duplicates
                if (combinedData.length > 0 && fileHasHeaders) {
                    fileContent = fileContent.slice(1);
                }

                // Inject path attributes into each row
                fileContent = fileContent.map(row => ({
                    ...pathAttributes,  // Add path attributes first
                    ...row             // Original data second (in case of conflicts)
                }));

                combinedData = combinedData.concat(fileContent);

                // Check if we've reached the row limit
                if (fileRowLimit && combinedData.length >= fileRowLimit) {
                    combinedData = combinedData.slice(0, fileRowLimit);
                    break; // Stop processing more files
                }
            }
        } catch (error) {
            console.error(error);
            throw new Error(`[Node Execution Error] Failed to process S3 files:\n\n${error.message}`);
        }
    } else if (fileSource === 'adls') {
        // Get Azure ADLS credentials
        let credentials = {};
        if (node.props.adlsCredentials) {
            try {
                credentials = await cdb.readCredential('azure', node.props.adlsCredentials);
            } catch (error) {
                console.error(error);
                throw new Error(`[Node Execution Error] Failed to retrieve credentials for Azure ADLS`);
            }
        }

        const containerName = node.props.adlsContainer || '';
        const filePath = node.props.adlsFilePath || '';
        const sheetName = node.props.excelSheetName || '';
        const tableIndex = parseInt(node.props.documentTableIndex) || 0;

        try {
            // File extensions to read
            const fileExt = `.${fileType.trim().toLowerCase()}`;
            
            // Get list of files in the cloud storage path
            const objectKeys = (await cloudFileHandler.listObjects(credentials.data, containerName, filePath))
                .filter((x) => path.extname(x).toLowerCase() === fileExt);
            
            if (!objectKeys.length) {
                throw new Error(`No files found in ADLS path: ${filePath}`);
            }

            // Process each file until row limit is reached (if specified)
            for (const objectKey of objectKeys) {
                // Skip if it's a directory marker
                if (objectKey.endsWith('/')) continue;

                // Extract attributes from the object key path
                const pathAttributes = extractPathAttributes(objectKey);

                const fileBuffer = await cloudFileHandler.getObject(credentials.data, containerName, objectKey);
                let fileContent = await fp.parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex);

                // Normalize JSON data to always be an array
                if (fileType === 'json' && fileContent && !Array.isArray(fileContent)) {
                    fileContent = [fileContent];
                }

                // If not first file and has headers, remove header row to avoid duplicates
                if (combinedData.length > 0 && fileHasHeaders) {
                    fileContent = fileContent.slice(1);
                }

                // Inject path attributes into each row
                fileContent = fileContent.map(row => ({
                    ...pathAttributes,  // Add path attributes first
                    ...row             // Original data second (in case of conflicts)
                }));

                combinedData = combinedData.concat(fileContent);

                // Check if we've reached the row limit
                if (fileRowLimit && combinedData.length >= fileRowLimit) {
                    combinedData = combinedData.slice(0, fileRowLimit);
                    break; // Stop processing more files
                }
            }
        } catch (error) {
            console.error(error);
            throw new Error(`[Node Execution Error] Failed to process ADLS files:\n\n${error.message}`);
        }
    } else {
        // Handle local file
        try {
            const fileName = node.props.fileName;
            const sheetName = node.props.excelSheetName || '';
            const tableIndex = parseInt(node.props.documentTableIndex) || 0;
            const fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, node.id, fileName);
            combinedData = await fp.parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex);
            
            // Normalize JSON data to always be an array
            if (fileType === 'json' && combinedData && !Array.isArray(combinedData)) {
                combinedData = [combinedData];
            }
            
            // Apply row limit if specified
            if (fileRowLimit) {
                combinedData = combinedData.slice(0, fileRowLimit);
            }
        } catch (error) {
            console.error(error);
            throw new Error(`[Node Execution Error] Failed to process local file`);
        }
    }

    // Validate we have data
    if (!combinedData.length) {
        throw new Error(`[Node Execution Error] No data was loaded from the source`);
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: combinedData,
        headers: getHeaders(combinedData)
    };
}

/**
 * Executes an output-file node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} inputData - The data payload passed to the output node.
 * @returns {Object} - An object with nodeId, alias, and data collected from inputData.
 */
async function executeOutputFileNode(projectName, projectVersion, dataFlowName, node, inputData) {
    let data = null;
    const inputKeys = Object.keys(inputData);

    if (inputKeys.length > 0) {
        data = (inputData[inputKeys[0]] || {}).data;
    }
    
    // For spark/lambda execution, return S3 file path instead of processing locally
    const isSparkExecution = node.executionEngine === 'pyspark-lambda' || node.executionEngine === 'pyspark-glue';
    if (isSparkExecution) {
        const fileName = node.props.fileName;
        const s3BasePath = process.env.EXEC_PYSPARK_S3_BUCKET_NAME;
        const s3Prefix = process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA;
        const s3FilePath = `s3://${s3BasePath}/${s3Prefix}/${projectName}/${projectVersion}/${dataFlowName}/${node.id}/${fileName}`;
        
        // Return spark-compatible node structure
        return {
            nodeId: node.id,
            alias: node.props.alias,
            sparkFilePath: s3FilePath,
            data: data || [],
            headers: getHeaders(data || [])
        };
    }

    // Save file to downloads temporarily
    const downloadsDirectory = path.join(__dirname, '../downloads');
    
    // Use alias-based naming for S3/ADLS, fileName for local targets
    const fileTarget = node.props.fileTarget || 'local';
    let fileNameRaw;
    
    if ((fileTarget === 'local' || fileTarget === 's3' || fileTarget === 'adls') && node.props.fileName) {
        fileNameRaw = node.props.fileName;
        // Remove any file extension 
        fileNameRaw = fileNameRaw.split('.')[0];
    } else {
        // When fileName is not specified, use alias-based naming
        fileNameRaw = `${node.props.alias}`;
    }
    
    const fileTypeRaw = node.props.fileType;
    const fileDelimiterRaw = node.props.fileDelimiter;
    const excelSheetName = node.props.excelSheetName || null;
    
    // Add file type to filename
    fileNameRaw = `${fileNameRaw}.${fileTypeRaw}`;
    
    const s3PartitionKey = node.props.partitionKey || '';

    let files = [];
    try {
        if (s3PartitionKey) {
            // Validate data is an array and not empty
            if (!Array.isArray(data) || data.length === 0) {
                throw new Error('Data must be a non-empty array for partitioning');
            }

            // Handle multiple partition keys
            const partitionKeys = Array.isArray(s3PartitionKey) ? s3PartitionKey : [s3PartitionKey];
            
            // Validate all partition keys exist in the data
            for (const key of partitionKeys) {
                if (!data[0].hasOwnProperty(key)) {
                    throw new Error(`Partition key '${key}' not found in data`);
                }
            }

            // Get unique combinations of partition values
            const partitionCombinations = getUniquePartitionCombinations(data, partitionKeys);

            // Validate partition combinations don't contain null values
            for (const combination of partitionCombinations) {
                for (const value of Object.values(combination)) {
                    if (value == null) {
                        throw new Error(`Partition contains null or undefined values: ${JSON.stringify(combination)}`);
                    }
                }
            }

            // Write a file for each partition combination
            for (const combination of partitionCombinations) {
                // Filter data for this partition combination
                const partitionData = data.filter(row => {
                    return partitionKeys.every(key => row[key] === combination[key]);
                });
                
                // Create nested partition directory path
                const partitionPath = partitionKeys.map(key => `${key}=${combination[key]}`).join('/');
                const partitionDir = path.join(downloadsDirectory, partitionPath);
                
                // Ensure partition directory exists
                await fs.promises.mkdir(partitionDir, { recursive: true });

                // Write partitioned data
                const { filePath, fileType, fileName } = await lifh.writeFileData(
                    partitionDir,
                    fileNameRaw,
                    partitionData,
                    fileTypeRaw,
                    fileDelimiterRaw,
                    { excelSheetName }
                );

                files.push({
                    filePath,
                    fileType,
                    fileName,
                    partitionKeys: partitionKeys,
                    partitionCombination: combination,
                    partitionPath: partitionPath
                });
            }
        } else {
            // Non-partitioned case
            const { filePath, fileType, fileName } = await lifh.writeFileData(
                downloadsDirectory,
                fileNameRaw,
                data,
                fileTypeRaw,
                fileDelimiterRaw,
                { excelSheetName }
            );
            
            files.push({ filePath, fileType, fileName });
        }
    } catch (writeError) {
        console.error(writeError);
        throw new Error(`[Node Execution Error] ${writeError.message}`);
    }

    try {
        // Move saved files to file store
        for (const file of files) {
            const storeFileName = file.partitionPath 
                ? `${file.partitionPath}/${file.fileName}`
                : file.fileName;
                
            await fileStore.createFile(
                projectName,
                projectVersion,
                dataFlowName,
                node.id,
                storeFileName,
                file.filePath
            );
        }
    } catch (storeError) {
        console.error(storeError);
        throw new Error(`[Node Execution Error] Failed to save newly created file`);
    }

    // If target is S3, then upload to S3
    if (fileTarget === 's3') {
        let credentials = {};
        if (node.props.s3Credentials) {
            try {
                credentials = await cdb.readCredential('aws', node.props.s3Credentials);
            } catch (error) {
                console.error(error);
                throw new Error(`[Node Execution Error] Failed to retrieve credentials for S3`);
            }
        }
        
        // Get cross-account role credentials if specified
        const crossAccountRoleArn = node.props.crossAccountRoleArn;
        let s3Credentials = credentials.data;
        if (crossAccountRoleArn) {
            try {
                s3Credentials = await getS3Credentials(credentials.data, crossAccountRoleArn);
            } catch (error) {
                console.error(error);
                throw new Error(`[Node Execution Error] Failed to assume cross-account role: ${error.message}`);
            }
        }
        
        try {
            const bucketName = node.props.s3BucketName || '';
            const s3FilePrefix = node.props.s3FilePath || '';

            // Upload each file
            for (const file of files) {
                const s3FileName = file.partitionPath
                    ? path.posix.join(s3FilePrefix, file.partitionPath, file.fileName)
                    : path.posix.join(s3FilePrefix, file.fileName);

                const fileBuffer = await fileStore.readFile(
                    projectName,
                    projectVersion,
                    dataFlowName,
                    node.id,
                    file.partitionPath ? `${file.partitionPath}/${file.fileName}` : file.fileName
                );

                await cloudFileHandler.putObject(
                    s3Credentials,
                    bucketName,
                    s3FileName,
                    fileBuffer,
                    file.fileType
                );
            }
        } catch (s3Error) {
            console.error(s3Error);
            throw new Error(`[Node Execution Error] Failed to upload file to S3:\n\n${s3Error.message}`);
        }
    } else if (fileTarget === 'adls') {
        // Upload to Azure ADLS
        let credentials = {};
        if (node.props.adlsCredentials) {
            try {
                credentials = await cdb.readCredential('azure', node.props.adlsCredentials);
            } catch (error) {
                console.error(error);
                throw new Error(`[Node Execution Error] Failed to retrieve credentials for Azure ADLS`);
            }
        }
        
        try {
            const containerName = node.props.adlsContainer || '';
            const adlsFilePrefix = node.props.adlsFilePath || '';

            // Upload each file
            for (const file of files) {
                const adlsFileName = file.partitionPath
                    ? path.posix.join(adlsFilePrefix, file.partitionPath, file.fileName)
                    : path.posix.join(adlsFilePrefix, file.fileName);

                const fileBuffer = await fileStore.readFile(
                    projectName,
                    projectVersion,
                    dataFlowName,
                    node.id,
                    file.partitionPath ? `${file.partitionPath}/${file.fileName}` : file.fileName
                );

                await cloudFileHandler.putObject(
                    credentials.data,
                    containerName,
                    adlsFileName,
                    fileBuffer,
                    file.fileType
                );
            }
        } catch (adlsError) {
            console.error(adlsError);
            throw new Error(`[Node Execution Error] Failed to upload file to Azure ADLS:\n\n${adlsError.message}`);
        }
    }

    return {
        nodeId: node.id,
        alias: node.props.alias,
        data: data || [],
        headers: getHeaders(data)
    };
}

/**
 * Executes a replicate-file node by copying files from source S3 location to target S3 location.
 * Supports both single file and directory replication.
 * 
 * @param {Object} node - The node object containing replication properties:
 *   - s3Credentials: AWS credentials name
 *   - sourceS3BucketName: Source bucket name
 *   - sourceS3FilePath: Source file/directory path
 *   - targetS3BucketName: Target bucket name
 *   - targetS3FilePath: Target file/directory path
 * @returns {Object} - An object with nodeId, alias, and replication status
 */
async function executeReplicateFileNode(node) {
    // Get S3 credentials
    let credentials = {};
    if (node.props.s3Credentials) {
        try {
            credentials = await cdb.readCredential('aws', node.props.s3Credentials);
        } catch (error) {
            console.error(error);
            throw new Error(`[Node Execution Error] Failed to retrieve credentials for S3`);
        }
    }

    // Get cross-account role credentials if specified
    const crossAccountRoleArn = node.props.crossAccountRoleArn;
    let s3Credentials = credentials.data;
    if (crossAccountRoleArn) {
        try {
            s3Credentials = await getS3Credentials(credentials.data, crossAccountRoleArn);
        } catch (error) {
            console.error(error);
            throw new Error(`[Node Execution Error] Failed to assume cross-account role: ${error.message}`);
        }
    }

    const sourceBucket = node.props.sourceS3BucketName || '';
    const sourcePath = node.props.sourceS3FilePath || '';
    const targetBucket = node.props.targetS3BucketName || '';
    const targetPath = node.props.targetS3FilePath || '';

    try {
        // Get list of files in the source path
        const sourceObjects = await cloudFileHandler.listObjects(s3Credentials, sourceBucket, sourcePath);
        
        if (!sourceObjects.length) {
            throw new Error(`No files found in source cloud storage path: ${sourcePath}`);
        }

        // Track replication results
        const replicationResults = [];

        // Process each file
        for (const sourceKey of sourceObjects) {
            // Skip if it's a directory marker
            if (sourceKey.endsWith('/')) continue;

            // Determine target key
            let targetKey;
            if (sourceObjects.length === 1) {
                // Single file case - use targetPath as is
                targetKey = targetPath;
            } else {
                // Directory case - maintain relative path structure
                const relativePath = sourceKey.replace(sourcePath, '').replace(/^\//, '');
                targetKey = targetPath.endsWith('/')
                    ? `${targetPath}${relativePath}`
                    : `${targetPath}/${relativePath}`;
            }

            // Replicate the file
            try {
                await cloudFileHandler.duplicateObject(
                    s3Credentials,
                    sourceBucket,
                    sourceKey,
                    targetBucket,
                    targetKey
                );

                replicationResults.push({
                    source: `${sourceBucket}/${sourceKey}`,
                    target: `${targetBucket}/${targetKey}`,
                    status: 'success',
                    error: '',
                });
            } catch (error) {
                replicationResults.push({
                    source: `${sourceBucket}/${sourceKey}`,
                    target: `${targetBucket}/${targetKey}`,
                    status: 'failed',
                    error: error.message
                });
            }
        }

        // Check if any replications failed
        const failures = replicationResults.filter(r => r.status === 'failed');
        if (failures.length > 0) {
            throw new Error(`Failed to replicate ${failures.length} of ${replicationResults.length} files`);
        }

        return {
            nodeId: node.id,
            alias: node.props.alias,
            data: replicationResults,
            headers: getHeaders(replicationResults)
        };

    } catch (error) {
        console.error(error);
        throw new Error(`[Node Execution Error] Failed to replicate files:\n\n${error.message}`);
    }
}

/**
 * Executes an input-database node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @returns {Object} - An object with nodeId, alias, and data populated from node properties.
 */
async function executeInputDatabaseNode(node) {
    const { alias, queryText, client, connection: connectionName, database: databaseName, workgroup, table, rowLimit } = node.props;
    
    // Generate query from table name if queryText not provided (not for Glue)
    let finalQuery = queryText;
    if (!finalQuery && table && client !== 'glue') {
        const limit = rowLimit ? parseInt(rowLimit) : 0;
        // Use appropriate LIMIT/TOP syntax based on client
        if (client === 'fabric-lakehouse' || client === 'synapse-serverless') {
            finalQuery = limit > 0 ? `SELECT TOP ${limit} * FROM ${table}` : `SELECT * FROM ${table}`;
        } else {
            finalQuery = limit > 0 ? `SELECT * FROM ${table} LIMIT ${limit}` : `SELECT * FROM ${table}`;
        }
    }
    
    let tableData;
    try {
        if (client === 'glue') {
            let credentials = null;
            if (node.props.credentials) {
                credentials = await cdb.readCredential('aws', node.props.credentials);
                
                // Get cross-account role credentials if specified
                const crossAccountRoleArn = node.props.crossAccountRoleArn;
                if (crossAccountRoleArn) {
                    try {
                        const s3Credentials = await getS3Credentials(credentials.data, crossAccountRoleArn);
                        credentials.data = s3Credentials;
                    } catch (error) {
                        console.error(error);
                        throw new Error(`[Node Execution Error] Failed to assume cross-account role: ${error.message}`);
                    }
                }
            }
            tableData = await gldb.queryGlueTable(credentials, databaseName, finalQuery, workgroup);
        } else if (client === 'synapse-serverless') {
            // Azure Synapse Serverless SQL handling
            let azureCredentials = null;
            if (node.props.credentials) {
                const credentials = await cdb.readCredential('azure', node.props.credentials);
                azureCredentials = credentials.data;
            } else {
                // Use environment variables as fallback
                azureCredentials = {
                    clientId: process.env.AZURE_SYNAPSE_CLIENT_ID,
                    clientSecret: process.env.AZURE_SYNAPSE_CLIENT_SECRET,
                    tenantId: process.env.AZURE_SYNAPSE_TENANT_ID
                };
            }
            
            const endpoint = node.props.endpoint || process.env.AZURE_SYNAPSE_ENDPOINT;
            const syndb = require('../interfaces/Azure_Synapse_Interface_ServerlessSQL.js');
            tableData = await syndb.querySynapseTable(azureCredentials, endpoint, databaseName, finalQuery);
        } else if (client === 'fabric-lakehouse') {
            // Azure Fabric Lakehouse handling
            let azureCredentials = null;
            if (node.props.credentials) {
                const credentials = await cdb.readCredential('azure', node.props.credentials);
                azureCredentials = credentials.data;
            } else {
                // Use environment variables as fallback
                azureCredentials = {
                    clientId: process.env.AZURE_FABRIC_CLIENT_ID,
                    clientSecret: process.env.AZURE_FABRIC_CLIENT_SECRET,
                    tenantId: process.env.AZURE_FABRIC_TENANT_ID
                };
            }
            
            // Use environment variable fallback for endpoint and database if not provided (handle empty strings too)
            const endpoint = (node.props.endpoint && node.props.endpoint.trim()) || process.env.AZURE_FABRIC_ENDPOINT;
            const database = (databaseName && databaseName.trim()) || process.env.AZURE_FABRIC_DATABASE || process.env.AZURE_FABRIC_LAKEHOUSE_NAME;
            const fabricdb = require('../interfaces/Azure_Fabric_Interface_Lakehouse.js');
            tableData = await fabricdb.queryFabricLakehouse(azureCredentials, endpoint, database, finalQuery);
        } else {
            const connection = await cdb.readCredential(client, connectionName);
            tableData = await dnc.getDataFromQuery(client, connection.data, finalQuery);
        }
    } catch (dbError) {
        console.error(dbError);
        throw new Error(`[Node Execution Error] Failed to retrieve data from database:\n\n${dbError.message}`);
    }

    // Apply row limit if specified and using custom queryText (not auto-generated from table)
    if (queryText && rowLimit) {
        const limit = parseInt(rowLimit);
        if (limit > 0 && tableData.length > limit) {
            tableData = tableData.slice(0, limit);
        }
    }

    return {
        nodeId: node.id,
        alias: alias,
        data: tableData,
        headers: getHeaders(tableData)
    };
}

/**
 * Executes an output-database node.
 * 
 * @param {Object} node - The node object containing node-specific properties.
 * @param {Object} inputData - The data payload containing table data for the database.
 * @returns {Object} - An object with nodeId, alias, and inserted data populated from node properties.
 */
async function executeOutputDatabaseNode(node, inputData) {
    const { alias, sourceName, targetTable, truncate, client, database: databaseName, workgroup } = node.props;
    
    let headers, rowData;
    try {
        headers = (inputData[sourceName.id] || {}).headers || [];
        rowData = ((inputData[sourceName.id] || {}).data || []).map((x) => {
            delete x['id'];
            return x;
        });
    } catch (dataError) {
        console.error(dataError);
        throw new Error(`[Node Execution Error] Failed to prepare insert data for database`);
    }

    let insertedData;
    
    // Handle Glue database writes via Athena
    if (client === 'glue') {
        try {
            let awsCredentials = null;
            if (node.props.credentials) {
                const credentials = await cdb.readCredential('aws', node.props.credentials);
                
                // Get cross-account role credentials if specified
                const crossAccountRoleArn = node.props.crossAccountRoleArn;
                if (crossAccountRoleArn) {
                    try {
                        awsCredentials = await getS3Credentials(credentials.data, crossAccountRoleArn);
                    } catch (error) {
                        console.error(error);
                        throw new Error(`[Node Execution Error] Failed to assume cross-account role: ${error.message}`);
                    }
                } else {
                    awsCredentials = credentials.data;
                }
            }
            
            // Note: Truncate is not supported for Glue tables (disabled in UI)
            // Insert data in batches (Athena has query size limits)
            const BATCH_SIZE = 100; // Athena performs better with reasonable batch sizes
            
            for (let i = 0; i < rowData.length; i += BATCH_SIZE) {
                const batch = rowData.slice(i, i + BATCH_SIZE);
                const insertQuery = buildGlueInsertQuery(targetTable, headers, batch);
                await gldb.queryGlueTable(awsCredentials, databaseName, insertQuery, workgroup);
            }
            
            insertedData = rowData;
            
        } catch (glueError) {
            console.error(glueError);
            throw new Error(`[Node Execution Error] Failed to insert data into Glue table:\n\n${glueError.message}`);
        }
    } else if (client === 'synapse-serverless') {
        // Handle Azure Synapse Serverless SQL writes via CETAS
        try {
            let azureCredentials = null;
            if (node.props.credentials) {
                const credentials = await cdb.readCredential('azure', node.props.credentials);
                azureCredentials = credentials.data;
            } else {
                // Use environment variables as fallback
                azureCredentials = {
                    clientId: process.env.AZURE_SYNAPSE_CLIENT_ID,
                    clientSecret: process.env.AZURE_SYNAPSE_CLIENT_SECRET,
                    tenantId: process.env.AZURE_SYNAPSE_TENANT_ID
                };
            }
            
            const endpoint = node.props.endpoint || process.env.AZURE_SYNAPSE_ENDPOINT;
            const syndb = require('../interfaces/Azure_Synapse_Interface_ServerlessSQL.js');
            
            // Initialize Synapse objects (external data source, file format)
            await syndb.initializeSynapseObjects(
                azureCredentials,
                endpoint,
                databaseName,
                process.env.AZURE_STORAGE_ACCOUNT_NAME,
                process.env.ADLS_FILESTORE_CONTAINER_NAME || 'kpmg-low-code-data'
            );
            
            // Note: Truncate is not supported for Synapse serverless (disabled in UI)
            // Write data using CETAS to create Parquet files in ADLS
            const cetasQuery = buildSynapseCETASQuery(
                targetTable,
                headers,
                rowData,
                process.env.AZURE_STORAGE_ACCOUNT_NAME,
                process.env.ADLS_FILESTORE_CONTAINER_NAME || 'kpmg-low-code-data'
            );
            await syndb.querySynapseTable(azureCredentials, endpoint, databaseName, cetasQuery);
            
            insertedData = rowData;
            
        } catch (synapseError) {
            console.error(synapseError);
            throw new Error(`[Node Execution Error] Failed to write data to Synapse (ADLS):\n\n${synapseError.message}`);
        }
    } else if (client === 'fabric-lakehouse') {
        // Handle Azure Fabric Lakehouse writes
        try {
            let azureCredentials = null;
            if (node.props.credentials) {
                const credentials = await cdb.readCredential('azure', node.props.credentials);
                azureCredentials = credentials.data;
            } else {
                // Use environment variables as fallback
                azureCredentials = {
                    clientId: process.env.AZURE_FABRIC_CLIENT_ID,
                    clientSecret: process.env.AZURE_FABRIC_CLIENT_SECRET,
                    tenantId: process.env.AZURE_FABRIC_TENANT_ID
                };
            }
            
            // Use environment variable fallback for endpoint and database if not provided
            const endpoint = node.props.endpoint || process.env.AZURE_FABRIC_ENDPOINT;
            const database = databaseName || process.env.AZURE_FABRIC_DATABASE;
            const fabricdb = require('../interfaces/Azure_Fabric_Interface_Lakehouse.js');
            
            // Write data using Fabric Lakehouse interface
            await fabricdb.writeFabricLakehouse(
                azureCredentials,
                endpoint,
                database,
                targetTable,
                rowData,
                truncate || false
            );
            
            insertedData = rowData;
            
        } catch (fabricError) {
            console.error(fabricError);
            throw new Error(`[Node Execution Error] Failed to write data to Fabric Lakehouse:\n\n${fabricError.message}`);
        }
    } else {
        // Handle regular database writes
        const connection = await cdb.readCredential(client, node.props.connection);
        
        try {
            insertedData = await dnc.insertDataToTable(client, connection.data, targetTable, headers, rowData, truncate);
        } catch (dbError) {
            console.error(dbError);
            throw new Error(`[Node Execution Error] Failed to insert data into database:\n\n${dbError.message}`);
        }
    }

    return {
        nodeId: node.id,
        alias: alias,
        data: insertedData,
        headers: getHeaders(insertedData)
    };
}

/**
 * Builds an INSERT query for Glue/Athena
 * @param {string} tableName - Target table name
 * @param {Array<string>} headers - Column headers
 * @param {Array<Object>} rowData - Array of data objects to insert
 * @returns {string} SQL INSERT query
 */
function buildGlueInsertQuery(tableName, headers, rowData) {
    if (!rowData || rowData.length === 0) {
        throw new Error('No data to insert');
    }
    
    // Use the headers or derive from first row
    const columns = headers && headers.length > 0 
        ? headers 
        : Object.keys(rowData[0]);
    
    // Build VALUES clauses
    const valuesClauses = rowData.map(row => {
        const values = columns.map(col => {
            const value = row[col];
            // Handle null/undefined
            if (value === null || value === undefined) {
                return 'NULL';
            }
            // Keep numbers unquoted for proper type matching
            if (typeof value === 'number') {
                return value;
            }
            // Escape single quotes and wrap in quotes for strings
            const escapedValue = String(value).replace(/'/g, "''");
            return `'${escapedValue}'`;
        });
        return `(${values.join(', ')})`;
    });
    
    // Build complete INSERT statement
    const columnList = columns.join(', ');
    const valuesString = valuesClauses.join(', ');
    
    return `INSERT INTO ${tableName} (${columnList}) VALUES ${valuesString}`;
}

/**
 * Builds CETAS query for Azure Synapse Serverless to write data to ADLS as Parquet
 * @param {string} tableName - Target table/folder name
 * @param {Array<string>} headers - Column headers
 * @param {Array<Object>} rowData - Array of data objects to write
 * @param {string} storageAccount - Azure storage account name
 * @param {string} container - ADLS container name
 * @returns {string} CETAS SQL query
 */
function buildSynapseCETASQuery(tableName, headers, rowData, storageAccount, container) {
    if (!rowData || rowData.length === 0) {
        throw new Error('No data to write');
    }
    
    // Use the headers or derive from first row
    const columns = headers && headers.length > 0 
        ? headers 
        : Object.keys(rowData[0]);
    
    // Build SELECT VALUES clauses (inline data)
    const valuesClauses = rowData.map(row => {
        const values = columns.map(col => {
            const value = row[col];
            // Handle null/undefined
            if (value === null || value === undefined) {
                return 'NULL';
            }
            // Keep numbers unquoted
            if (typeof value === 'number') {
                return value;
            }
            // Escape single quotes and wrap in quotes for strings
            const escapedValue = String(value).replace(/'/g, "''");
            return `'${escapedValue}'`;
        });
        return `(${values.join(', ')})`;
    });
    
    // Build column list with aliases
    const columnAliases = columns.map((col, idx) => `Col${idx + 1} AS [${col}]`).join(', ');
    
    // Generate timestamp for unique folder path
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const tableSuffix = timestamp.replace(/-/g, '_');
    
    // Build CETAS query
    const cetasQuery = `CREATE EXTERNAL TABLE [${tableName}_${tableSuffix}]
WITH (
    LOCATION = 'synapse-output/${tableName}/${timestamp}/',
    DATA_SOURCE = [SynapseDataSource],
    FILE_FORMAT = [ParquetFormat]
)
AS
SELECT ${columnAliases}
FROM (VALUES ${valuesClauses.join(', ')}) AS DataTable(${columns.map((_, idx) => `Col${idx + 1}`).join(', ')})`;
    
    return cetasQuery;
}

/**
 * Extracts key-value pairs from an S3 path
 * @param {string} path - S3 object path
 * @returns {Object} - Object containing extracted attributes
 */
function extractPathAttributes(path) {
    const attributes = {};
    const parts = path.split('/');

    parts.forEach(part => {
        if (part.includes('=')) {
            const [key, value] = part.split('=');
            if (key && value) {
                attributes[key.trim()] = value.trim();
            }
        }
    });

    return attributes;
}

/**
 * Gets unique combinations of partition values for multiple partition keys
 * @param {Array} data - Array of data objects
 * @param {Array} partitionKeys - Array of partition key names
 * @returns {Array} - Array of unique partition combinations
 */
function getUniquePartitionCombinations(data, partitionKeys) {
    const combinationsMap = new Map();
    
    for (const row of data) {
        // Create a combination object for this row
        const combination = {};
        for (const key of partitionKeys) {
            combination[key] = row[key];
        }
        
        // Use JSON string as a unique key for the combination
        const combinationKey = JSON.stringify(combination);
        if (!combinationsMap.has(combinationKey)) {
            combinationsMap.set(combinationKey, combination);
        }
    }
    
    return Array.from(combinationsMap.values());
}

/**
 * Retrieves file headers from an input-file node without loading the full dataset.
 * Reads only the first row of data to extract column names.
 * Supports local, S3, and ADLS file sources.
 *
 * @param {string} projectName - The name of the project.
 * @param {string} projectVersion - The version of the project.
 * @param {string} dataFlowName - The name of the data flow.
 * @param {Object} nodeProps - The node properties containing file source configuration.
 * @param {string} nodeId - The node ID (used for local file path resolution).
 * @returns {Promise<string[]>} - Array of column header names.
 */
async function getInputFileHeaders(projectName, projectVersion, dataFlowName, nodeProps, nodeId) {
    const fileType = nodeProps.fileType;
    const fileDelimiter = nodeProps.fileDelimiter || ',';
    const fileHasHeaders = nodeProps.fileHasHeaders === 'yes';
    const fileSource = nodeProps.fileSource;
    let parsedData = [];

    if (fileSource === 's3') {
        // Get S3 credentials
        let credentials = {};
        if (nodeProps.s3Credentials) {
            credentials = await cdb.readCredential('aws', nodeProps.s3Credentials);
        }

        // Get cross-account role credentials if specified
        const crossAccountRoleArn = nodeProps.crossAccountRoleArn;
        let s3Credentials = credentials.data;
        if (crossAccountRoleArn) {
            s3Credentials = await getS3Credentials(credentials.data, crossAccountRoleArn);
        }

        const bucketName = nodeProps.s3BucketName || '';
        const filePath = nodeProps.s3FilePath || '';
        const sheetName = nodeProps.excelSheetName || '';
        const tableIndex = parseInt(nodeProps.documentTableIndex) || 0;

        // File extensions to read
        const fileExt = `.${fileType.trim().toLowerCase()}`;

        // Get list of files and use only the first one for headers
        const objectKeys = (await cloudFileHandler.listObjects(s3Credentials, bucketName, filePath))
            .filter((x) => path.extname(x).toLowerCase() === fileExt)
            .filter((x) => !x.endsWith('/'));

        if (!objectKeys.length) {
            throw new Error(`No files found in S3 path: ${filePath}`);
        }

        const fileBuffer = await cloudFileHandler.getObject(s3Credentials, bucketName, objectKeys[0]);
        parsedData = await fp.parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex);

    } else if (fileSource === 'adls') {
        // Get Azure ADLS credentials
        let credentials = {};
        if (nodeProps.adlsCredentials) {
            credentials = await cdb.readCredential('azure', nodeProps.adlsCredentials);
        }

        const containerName = nodeProps.adlsContainer || '';
        const filePath = nodeProps.adlsFilePath || '';
        const sheetName = nodeProps.excelSheetName || '';
        const tableIndex = parseInt(nodeProps.documentTableIndex) || 0;

        // File extensions to read
        const fileExt = `.${fileType.trim().toLowerCase()}`;

        // Get list of files and use only the first one for headers
        const objectKeys = (await cloudFileHandler.listObjects(credentials.data, containerName, filePath))
            .filter((x) => path.extname(x).toLowerCase() === fileExt)
            .filter((x) => !x.endsWith('/'));

        if (!objectKeys.length) {
            throw new Error(`No files found in ADLS path: ${filePath}`);
        }

        const fileBuffer = await cloudFileHandler.getObject(credentials.data, containerName, objectKeys[0]);
        parsedData = await fp.parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex);

    } else {
        // Handle local file (stored in fileStore - S3/ADLS/local depending on STORAGE_PROVIDER)
        try {
            const fileName = nodeProps.fileName;
            const sheetName = nodeProps.excelSheetName || '';
            const tableIndex = parseInt(nodeProps.documentTableIndex) || 0;
            const fileBuffer = await fileStore.readFile(projectName, projectVersion, dataFlowName, nodeId, fileName);
            parsedData = await fp.parseFileData(fileBuffer, fileType, fileDelimiter, fileHasHeaders, sheetName, tableIndex);
        } catch (err) {
            console.warn(`[getInputFileHeaders] Could not read local file for node ${nodeId}: ${err.message}`);
            return []; // Return empty headers - file may not be uploaded yet
        }
    }

    // Normalize JSON data to always be an array
    if (fileType === 'json' && parsedData && !Array.isArray(parsedData)) {
        parsedData = [parsedData];
    }

    // Extract headers from the first row only
    return getHeaders(parsedData.slice(0, 1));
}

module.exports = {
    executeInputFileNode,
    executeOutputFileNode,
    executeReplicateFileNode,
    executeInputDatabaseNode,
    executeOutputDatabaseNode,
    getInputFileHeaders
};