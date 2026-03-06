const { S3Client, ListObjectsV2Command, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, CopyObjectCommand } = require('@aws-sdk/client-s3');

/** Update as needed **/

const region = process.env.REGION;

/** **************** **/

/**
 * Lists objects in an S3 bucket based on the provided prefix.
 *
 * @param {Object} awsCredentials - AWS credentials object containing accessKeyId, secretAccessKey, and region.
 * @param {string} bucketName - The name of the S3 bucket.
 * @param {string} prefix - The prefix of the objects to list.
 * @returns {Promise<string[]>} - A promise that resolves to an array of object keys.
 */
async function listObjects(awsCredentials, bucketName, prefix) {
    // Compile s3 configuration data
    const s3Config = { region };
    if (awsCredentials) {
        s3Config.credentials = awsCredentials;
    }

    // Create new S3 client instance
    const s3Client = new S3Client(s3Config);

    try {
        const listObjectsCommand = new ListObjectsV2Command({
            Bucket: bucketName,
            Prefix: prefix
        });

        const listObjectsResponse = await s3Client.send(listObjectsCommand);

        const objectKeys = (listObjectsResponse.Contents || []).map(obj => obj.Key);

        return objectKeys;
    } catch (err) {
        throw new Error(`Failed to list objects: ${err.message}`);
    }
}

/**
 * Lists directories in an S3 bucket based on the provided prefix.
 *
 * @param {Object} awsCredentials - AWS credentials object containing accessKeyId, secretAccessKey, and region.
 * @param {string} bucketName - The name of the S3 bucket.
 * @param {string} prefix - The prefix of the objects to list.
 * @returns {Promise<string[]>} - A promise that resolves to an array of directory names.
 */
async function listDirectories(awsCredentials, bucketName, prefix) {
    // Compile s3 configuration data
    const s3Config = { region };
    if (awsCredentials) {
        s3Config.credentials = awsCredentials;
    }

    // Create new S3 client instance
    const s3Client = new S3Client(s3Config);

    try {
        const listObjectsCommand = new ListObjectsV2Command({
            Bucket: bucketName,
            Prefix: prefix
        });

        const listObjectsResponse = await s3Client.send(listObjectsCommand);

        // Extract directories from CommonPrefixes
        const directories = (listObjectsResponse.Contents || []).map(obj => {
            // Extract the directory name from the CommonPrefix
            const fullPath = obj.Key;
            const directory = fullPath.replace(`${prefix}/`, '').split('/')[0];
            return directory;
        });

        // Remove any duplicates and return the list of directories
        const uniqueDirectories = [...new Set(directories)];

        return uniqueDirectories;
    } catch (err) {
        throw new Error(`Failed to list directories: ${err.message}`);
    }
}

/**
 * Function to put an object into an S3 bucket.
 * 
 * @param {Object} awsCredentials - AWS credentials object containing accessKeyId, secretAccessKey, and region.
 * @param {string} bucketName - The name of the S3 bucket.
 * @param {string} fileName - The key (file name) of the object in the S3 bucket.
 * @param {Buffer|string} fileContent - The content to be uploaded.
 * @param {string} [contentType] - The MIME type of the file. Defaults to 'application/octet-stream'.
 * @returns {Promise<void>} - A promise that resolves when the file is successfully uploaded.
 * @throws Will throw an error if the object cannot be uploaded.
 */
async function putObject(awsCredentials, bucketName, fileName, fileContent, contentType = 'application/octet-stream') {
    // Compile s3 configuration data
    const s3Config = { region };
    if (awsCredentials) {
        s3Config.credentials = awsCredentials;
    }

    // Create new S3 client instance
    const s3Client = new S3Client(s3Config);

    try {
        const command = new PutObjectCommand({
            Bucket: bucketName,
            Key: fileName,
            Body: fileContent,
            ContentType: contentType
        });

        await s3Client.send(command);
        
    } catch (err) {
        throw new Error(`Failed to upload object: ${err.message}`);
    }
}

/**
 * Function to get an object from an S3 bucket and return its content as a string or buffer.
 * 
 * @param {Object} awsCredentials - AWS credentials object containing accessKeyId, secretAccessKey, and region.
 * @param {string} bucketName - The name of the S3 bucket.
 * @param {string} fileName - The key (file name) of the object in the S3 bucket.
 * @param {boolean} asString - Flag indicating if the result should be returned as a string (default is false, returning as buffer).
 * @returns {Promise<string|Buffer>} - A promise that resolves to the file content as a string or buffer.
 * @throws Will throw an error if the object cannot be retrieved.
 */
async function getObject(awsCredentials, bucketName, fileName, asString = false) {
    // Compile s3 configuration data
    const s3Config = { region };
    if (awsCredentials) {
        s3Config.credentials = awsCredentials;
    }

    // Create new S3 client instance
    const s3Client = new S3Client(s3Config);

    try {
        const command = new GetObjectCommand({
            Bucket: bucketName,
            Key: fileName
        });

        const response = await s3Client.send(command);
        const fileContent = await streamToBuffer(response.Body);

        return asString ? fileContent.toString() : fileContent;
        
    } catch (err) {
        throw new Error(`Failed to retrieve object: ${err.message}`);
    }
}

/**
 * Deletes an object from an S3 bucket.
 *
 * @param {Object} awsCredentials - AWS credentials object containing accessKeyId, secretAccessKey, and region.
 * @param {string} bucketName - The name of the S3 bucket.
 * @param {string} key - The key of the object to delete.
 */
async function deleteObject(awsCredentials, bucketName, key) {
    // Compile s3 configuration data
    const s3Config = { region };
    if (awsCredentials) {
        s3Config.credentials = awsCredentials;
    }

    // Create new S3 client instance
    const s3Client = new S3Client(s3Config);

    try {
        const deleteObjectCommand = new DeleteObjectCommand({
            Bucket: bucketName,
            Key: key
        });

        await s3Client.send(deleteObjectCommand);

    } catch (err) {
        throw new Error(`Failed to delete object: ${err.message}`);
    }
}

/**
 * Function to duplicate an object from one S3 location to another.
 * Can copy within the same bucket or across different buckets.
 * 
 * @param {Object} awsCredentials - AWS credentials object containing accessKeyId, secretAccessKey, and region.
 * @param {string} sourceBucketName - The name of the source S3 bucket.
 * @param {string} sourceFileName - The key (file name) of the source object.
 * @param {string} targetBucketName - The name of the target S3 bucket.
 * @param {string} targetFileName - The key (file name) for the copied object.
 */
async function duplicateObject(awsCredentials, sourceBucketName, sourceFileName, targetBucketName, targetFileName) {
    // Compile s3 configuration data
    const s3Config = { region };
    if (awsCredentials) {
        s3Config.credentials = awsCredentials;
    }

    // Create new S3 client instance
    const s3Client = new S3Client(s3Config);

    try {
        const command = new CopyObjectCommand({
            CopySource: `${sourceBucketName}/${encodeURIComponent(sourceFileName)}`,
            Bucket: targetBucketName,
            Key: targetFileName
        });

        await s3Client.send(command);
        
    } catch (err) {
        throw new Error(`Failed to duplicate object: ${err.message}`);
    }
}

/**
 * Helper function to convert a Readable stream to a buffer.
 * @param {Readable} stream - The Readable stream to convert.
 * @returns {Promise<Buffer>} - A promise that resolves to a buffer containing the stream's contents.
 */
function streamToBuffer(stream) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
};

module.exports = {
    listObjects,
    listDirectories,
    putObject,
    getObject,
    deleteObject,
    duplicateObject
};