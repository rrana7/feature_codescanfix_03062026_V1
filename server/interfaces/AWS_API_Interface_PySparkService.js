// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const path = require('path');
const https = require('https');
const axios = require('axios');

// Base S3 path for PySpark execution engine
const sqlExecS3Path = 's3://' + path.posix.join(process.env.EXEC_PYSPARK_S3_BUCKET_NAME, process.env.EXEC_PYSPARK_S3_PREFIX_OP_DATA);

// Create an Axios instance with custom https agent
const axiosInstance = axios.create({
    httpsAgent: new https.Agent({
        rejectUnauthorized: false // Disable SSL verification for self-signed certificates
    })
});


/**
 * Starts a PySpark service for processing data flow nodes.
 * @param {string} projectName - Name of the project.
 * @param {string} projectVersion - Version of the project.
 * @param {string} dataFlowName - Name of the data flow.
 * @param {Array} nodes - Array of nodes to process.
 * @returns {Object} - Object containing success status, jobId, batchId and error message if failed.
 */
async function startPySparkJob(projectName, projectVersion, dataFlowName, nodes) {
    try {
        // Validate inputs
        if (!projectName || !projectVersion || !dataFlowName || !Array.isArray(nodes)) {
            return {
                success: false,
                error: 'Missing or invalid required parameters'
            };
        }

        // Generate batchId
        const batchId = Date.now();

        // Construct the request payload
        const requestPayload = {
            batchID: batchId,
            s3Path: sqlExecS3Path,
            outputPath: path.posix.join(projectName, projectVersion, dataFlowName),
            payload: nodes
        };

        // Make the API call to the PySpark service
        const processUrl = `${process.env.EXEC_PYSPARK_API_ENDPOINT}/process-workflow`;
        const response = await axiosInstance.post(
            processUrl,
            requestPayload,
            {
                headers: { 
                    'Content-Type': 'application/json'
                }
            }
        );

        // Check if the request was successful
        if (response.status === 200 && response.data?.jobRunId) {
            return {
                success: true,
                jobId: response.data.jobRunId,
                batchId: batchId
            };
        } else {
            return {
                success: false,
                error: 'PySpark service started but did not return a valid response'
            };
        }

    } catch (error) {
        // Handle different types of errors
        const errorMessage = error.response?.data?.error || 
                           error.message || 
                           'Unknown error occurred while starting PySpark service';

        console.error('PySpark Service Error:', {
            message: error.message,
            response: error.response?.data,
            status: error.response?.status
        });

        return {
            success: false,
            error: errorMessage
        };
    }
}

/**
 * Checks the status of a PySpark job.
 * @param {string} jobRunId - ID of the job run to check.
 * @returns {Object} - Object containing job status information.
 */
async function checkPySparkJobStatus(jobRunId) {
    try {
        if (!jobRunId) {
            return {
                success: false,
                error: 'Missing job run ID'
            };
        }

        const statusUrl = `${process.env.EXEC_PYSPARK_API_ENDPOINT}/job-status/${jobRunId}`;
        const response = await axiosInstance.get(statusUrl);
        
        const status = response.data.status;

        // Map status to success/failure
        if (status === 'SUCCEEDED') {
            return {
                success: true,
                status: status
            };
        } else if (['FAILED', 'TIMEOUT', 'STOPPED'].includes(status)) {
            return {
                success: false,
                status: status,
                error: `Job failed with status: ${status}`
            };
        } else {
            // For statuses like 'RUNNING', 'PENDING', etc.
            return {
                success: true,
                status: status,
                inProgress: true
            };
        }

    } catch (error) {
        console.error('Error checking job status:', {
            message: error.message,
            response: error.response?.data,
            status: error.response?.status
        });

        return {
            success: false,
            error: error.response?.data?.error || 
                   error.message || 
                   'Error occurred while checking job status'
        };
    }
}

module.exports = {
    startPySparkJob,
    checkPySparkJobStatus
};