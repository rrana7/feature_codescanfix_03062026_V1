const axios = require('axios');
const fs = require('fs').promises;
const AWS = require('aws-sdk');

// Configure AWS SDK to use credentials from AWS CLI
AWS.config.update({
    region: 'us-east-1',
    credentials: new AWS.SharedIniFileCredentials({ profile: 'default' })
});

class SparkTestClient {
    constructor(apiEndpoint) {
        // Remove /process-workflow from the end if it exists
        this.apiEndpoint = apiEndpoint
            .replace(/\/+$/, '')  // Remove trailing slashes
            .replace(/\/process-workflow$/, '');  // Remove endpoint name if present
        
        this.statusCheckInterval = 10000; // 10 seconds
        
        // Initialize S3 client with specific configuration
        this.s3 = new AWS.S3({
            signatureVersion: 'v4',
            maxRetries: 3
        });
        
        // Progress tracking
        this.totalNodes = 0;
        this.completedNodes = 0;
        
        // Node timing
        this.nodeStartTimes = new Map();
        this.nodeDurations = new Map();

        console.log('Using API endpoint:', this.apiEndpoint);
    }

    async run(workflowJsonPath) {
        try {
            // Read workflow JSON
            console.log(`Reading workflow from ${workflowJsonPath}`);
            const workflowData = JSON.parse(await fs.readFile(workflowJsonPath, 'utf8'));

            // Initialize progress tracking
            this.totalNodes = workflowData.payload.length;
            console.log(`Total nodes to process: ${this.totalNodes}`);

            // Initialize node timing
            for (const node of workflowData.payload) {
                this.nodeStartTimes.set(node.dataframe, Date.now());
            }

            // Start the job
            console.log('Starting Glue job...');
            //const processUrl = `${this.apiEndpoint}/process-workflow`;
            const processUrl = `${this.apiEndpoint}/process-workflow`;
            console.log(`POST ${processUrl}`);
            
            const startResponse = await axios.post(
                processUrl,
                workflowData,
                {
                    headers: { 
                        'Content-Type': 'application/json'
                    }
                }
            );

            console.log('Start Response:', startResponse.data);
            const jobRunId = startResponse.data.jobRunId;
            console.log(`Job started with Run ID: ${jobRunId}`);

            // Start monitoring both job status and node outputs
            await Promise.all([
                this.monitorJobStatus(jobRunId),
                this.monitorNodeOutputs(workflowData)
            ]);

            // Print final timing summary
            console.log('\nNode Processing Times:');
            const sortedDurations = Array.from(this.nodeDurations.entries())
                .sort((a, b) => a[1] - b[1]);
            
            for (const [nodeName, duration] of sortedDurations) {
                console.log(`  ${nodeName}: ${duration.toFixed(2)} seconds`);
            }

        } catch (error) {
            console.error('Error Details:', {
                message: error.message,
                response: error.response?.data,
                status: error.response?.status,
                headers: error.response?.headers
            });
            throw error;
        }
    }

    async monitorJobStatus(jobRunId) {
        while (true) {
            try {
                const statusUrl = `${this.apiEndpoint}/job-status/${jobRunId}`;
                const statusResponse = await axios.get(statusUrl);
                const status = statusResponse.data.status;
                console.log(`\nOverall job status: ${status}`);

                if (status === 'SUCCEEDED') {
                    console.log('Job completed successfully');
                    break;
                } else if (status === 'FAILED' || status === 'TIMEOUT' || status === 'STOPPED') {
                    throw new Error(`Job failed with status: ${status}`);
                }

                await new Promise(resolve => setTimeout(resolve, this.statusCheckInterval));
            } catch (error) {
                console.error('Error checking job status:', error.message);
                throw error;
            }
        }
    }

    async monitorNodeOutputs(workflowData) {
        const outputBasePath = `${workflowData.s3Path}/${workflowData.outputPath}/${workflowData.batchID}`;
        const nodeOutputsPath = `${outputBasePath}/node_outputs`;
        const processedNodes = new Set();
        
        while (true) {
            try {
                // Check for status.json to see if processing is complete
                try {
                    await this.getS3Object(`${outputBasePath}/status.json`);
                    console.log('Processing completed');
                    break;
                } catch (error) {
                    if (error.code !== 'NoSuchKey') {
                        throw error;
                    }
                    // Status file doesn't exist yet, continue monitoring
                }

                // List all objects in node_outputs directory
                const objects = await this.listS3Objects(nodeOutputsPath);
                
                // Process new node outputs
                for (const object of objects) {
                    const nodeName = object.Key.split('/').pop().replace('.json', '');
                    
                    if (!processedNodes.has(nodeName)) {
                        // Update progress
                        this.completedNodes++;
                        
                        // Calculate node duration
                        const startTime = this.nodeStartTimes.get(nodeName);
                        const duration = (Date.now() - startTime) / 1000;
                        this.nodeDurations.set(nodeName, duration);

                        console.log(`\nNode completed: ${nodeName}`);
                        console.log(`Progress: ${this.completedNodes}/${this.totalNodes} nodes (${Math.round(this.completedNodes/this.totalNodes*100)}%)`);
                        console.log(`Time taken: ${duration.toFixed(2)} seconds`);

                        try {
                            const nodeData = await this.getS3Object(`${nodeOutputsPath}/${nodeName}.json`);
                            console.log('Node output:');
                            console.log(JSON.stringify(nodeData, null, 2));
                            processedNodes.add(nodeName);
                        } catch (error) {
                            console.error(`Error reading node output for ${nodeName}:`, error.message);
                        }
                    }
                }

                await new Promise(resolve => setTimeout(resolve, this.statusCheckInterval));
            } catch (error) {
                console.error('Error monitoring node outputs:', error);
                throw error;
            }
        }

        // Get final status
        try {
            const statusData = await this.getS3Object(`${outputBasePath}/status.json`);
            console.log('\nFinal Status:');
            console.log(JSON.stringify(statusData, null, 2));
        } catch (error) {
            console.error('Error reading final status:', error);
            throw error;
        }
    }

    async listS3Objects(prefix) {
        try {
            const bucket = prefix.split('/')[2];
            const keyPrefix = prefix.split('/').slice(3).join('/');
            
            console.log(`Listing S3 objects: bucket=${bucket}, prefix=${keyPrefix}`);

            const params = {
                Bucket: bucket,
                Prefix: keyPrefix
            };

            const response = await this.s3.listObjectsV2(params).promise();
            return response.Contents || [];
        } catch (error) {
            console.error(`Error listing S3 objects for prefix ${prefix}:`, error);
            throw error;
        }
    }

    async getS3Object(path) {
        try {
            const bucket = path.split('/')[2];
            const key = path.split('/').slice(3).join('/');

            console.log(`Reading S3 object: bucket=${bucket}, key=${key}`);

            const response = await this.s3.getObject({
                Bucket: bucket,
                Key: key
            }).promise();

            return JSON.parse(response.Body.toString());
        } catch (error) {
            if (error.code === 'NoSuchKey') {
                console.log(`Object not found yet: ${path}`);
                throw error;
            } else if (error.code === 'AccessDenied') {
                console.error(`Access denied to S3 object: ${path}`);
                console.error('Please check AWS credentials and S3 bucket permissions');
                throw error;
            } else {
                console.error(`Error reading S3 object: ${path}`, error);
                throw error;
            }
        }
    }
}

// Usage
async function main() {
    const apiEndpoint = process.argv[2];
    const workflowJsonPath = process.argv[3];

    if (!apiEndpoint || !workflowJsonPath) {
        console.error('Usage: node test-client.js <api-endpoint> <workflow-json-path>');
        console.error('Example: node test-client.js https://xxxxx.execute-api.us-east-1.amazonaws.com/Prod workflow.json');
        process.exit(1);
    }

    console.log('Starting with:');
    console.log('API Endpoint:', apiEndpoint);
    console.log('Workflow JSON:', workflowJsonPath);

    const client = new SparkTestClient(apiEndpoint);
    await client.run(workflowJsonPath);
}

main().catch(console.error);
