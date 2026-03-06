const AWS = require('aws-sdk');
const fs = require('fs').promises;

class SparkTestClient {
    constructor(triggerFunction, statusCheckerFunction) {
        this.triggerFunction = triggerFunction;
        this.statusCheckerFunction = statusCheckerFunction;
        this.statusCheckInterval = 10000; // 10 seconds
        
        // Initialize AWS clients with explicit region
        this.lambda = new AWS.Lambda({ region: 'us-east-1' });
        this.s3 = new AWS.S3({
            region: 'us-east-1',
            signatureVersion: 'v4',
            maxRetries: 3
        });
        
        this.totalNodes = 0;
        this.completedNodes = 0;
        this.nodeStartTimes = new Map();
        this.nodeDurations = new Map();
        this.workflowData = null;

        console.log('Using Lambda functions:');
        console.log('Trigger:', this.triggerFunction);
        console.log('Status Checker:', this.statusCheckerFunction);
    }

    async invokeLambda(functionName, payload) {
        const params = {
            FunctionName: functionName,
            Payload: JSON.stringify(payload)
        };
    
        try {
            console.log(`Invoking Lambda function: ${functionName}`);
            console.log('Payload:', JSON.stringify(payload, null, 2));
            
            const response = await this.lambda.invoke(params).promise();
            console.log('Raw Lambda response:', response);
            
            if (response.FunctionError) {
                throw new Error(`Lambda execution failed: ${response.Payload}`);
            }
            
            const result = JSON.parse(response.Payload);
            console.log('Parsed response:', result);
            
            if (result.error) {
                throw new Error(result.error);
            }
            
            return result;
        } catch (error) {
            console.error('Lambda invocation error:', error);
            throw error;
        }
    }
    
    async monitorJobStatus(jobRunId) {
        const startTime = Date.now();  // Add this at the beginning
    
        while (true) {
            try {
                const response = await this.invokeLambda(
                    this.statusCheckerFunction,
                    {
                        jobRunId: jobRunId,
                        s3Path: this.workflowData.s3Path,
                        outputPath: this.workflowData.outputPath,
                        batchID: this.workflowData.batchID
                    }
                );
                
                if (response.error) {
                    throw new Error(response.error);
                }
    
                const status = response.status;
                console.log(`\nOverall job status: ${status}`);
                
                if (response.startedOn) {
                    console.log(`Started: ${response.startedOn}`);
                }
                if (response.completedOn) {
                    console.log(`Completed: ${response.completedOn}`);
                }
                if (response.executionTime) {
                    console.log(`Execution Time: ${response.executionTime} seconds`);
                }
    
                // Show node progress based on status
                if (status === 'SUCCEEDED' && response.nodes) {
                    const totalExecutionTime = (Date.now() - startTime) / 1000;
    
                    console.log('\nFinal Processing Times:');
                    const sortedNodes = [...response.nodes].sort((a, b) => a.processing_time - b.processing_time);
                    for (const node of sortedNodes) {
                        console.log(`  ${node.dataframe}: ${node.processing_time.toFixed(2)}s (${node.rows_processed} rows)`);
                    }
                    
                    console.log(`\nTotal Execution Time: ${totalExecutionTime.toFixed(2)} seconds`);
                    break;
                } else {
                    // Running status with incremental progress
                    if (response.completedNodes !== undefined) {
                        console.log(`\nProgress: ${response.completedNodes}/${response.totalNodes} nodes completed`);
                    }
                    
                    if (response.nodes && response.nodes.length > 0) {
                        console.log('\nProcessed Nodes:');
                        for (const node of response.nodes) {
                            console.log(`  ${node.name} (completed at ${node.lastModified})`);
                        }
                    }
                }
    
                if (status === 'FAILED' || status === 'TIMEOUT' || status === 'STOPPED') {
                    throw new Error(`Job failed with status: ${status}`);
                }
    
                await new Promise(resolve => setTimeout(resolve, this.statusCheckInterval));
            } catch (error) {
                console.error('Error checking job status:', error);
                throw error;
            }
        }
    }
    

    async run(workflowJsonPath) {
        try {
            console.log(`Reading workflow from ${workflowJsonPath}`);
            this.workflowData = JSON.parse(await fs.readFile(workflowJsonPath, 'utf8'));

            this.totalNodes = this.workflowData.payload.length;
            console.log(`Total nodes to process: ${this.totalNodes}`);

            for (const node of this.workflowData.payload) {
                this.nodeStartTimes.set(node.dataframe, Date.now());
            }

            console.log('Starting Glue job...');
            const startResponse = await this.invokeLambda(this.triggerFunction, this.workflowData);

            if (!startResponse.jobRunId) {
                throw new Error('No jobRunId returned from trigger function');
            }

            console.log('Start Response:', startResponse);
            console.log(`Job started with Run ID: ${startResponse.jobRunId}`);

            await this.monitorJobStatus(startResponse.jobRunId);

            console.log('\nNode Processing Times:');
            const sortedDurations = Array.from(this.nodeDurations.entries())
                .sort((a, b) => a[1] - b[1]);
            
            for (const [nodeName, duration] of sortedDurations) {
                console.log(`  ${nodeName}: ${duration.toFixed(2)} seconds`);
            }

        } catch (error) {
            console.error('Error Details:', error);
            throw error;
        }
    }
}

async function main() {
    const triggerFunction = process.argv[2];
    const statusCheckerFunction = process.argv[3];
    const workflowJsonPath = process.argv[4];

    if (!triggerFunction || !statusCheckerFunction || !workflowJsonPath) {
        console.error('Usage: node test-direct-lambda.js <trigger-function> <status-checker-function> <workflow-json-path>');
        process.exit(1);
    }

    console.log('Starting with:');
    console.log('Lambda Function:', triggerFunction);
    console.log('Status Checker Function:', statusCheckerFunction);
    console.log('Workflow JSON:', workflowJsonPath);

    const client = new SparkTestClient(triggerFunction, statusCheckerFunction);
    await client.run(workflowJsonPath);
}

main().catch(console.error);
