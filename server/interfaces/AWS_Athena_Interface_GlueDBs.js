// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { AthenaClient, StartQueryExecutionCommand, GetQueryResultsCommand, GetQueryExecutionCommand } = require('@aws-sdk/client-athena');

const REGION = process.env.REGION || 'us-east-1';
const MAX_RETRIES = 50;
const RETRY_INTERVAL_MS = 200;

/**
 * Queries a table in AWS Glue Database using Athena
 * @param {Object} awsCredentials - Optional AWS credentials object
 * @param {string} awsCredentials.accessKeyId - AWS access key
 * @param {string} awsCredentials.secretAccessKey - AWS auth key
 * @param {string} awsCredentials.sessionToken - AWS session token (optional)
 * @param {string} database - Glue database name
 * @param {string} query - SQL query to execute
 * @param {string} workgroup - Optional Athena workgroup name
 * @returns {Promise<Array>} Query results as array of objects
 * @throws {Error} If query fails or times out
 */
async function queryGlueTable(awsCredentials, database, query, workgroup = null) {
    // Compile Athena configuration
    const athenaConfig = { region: REGION };
    if (awsCredentials) {
        athenaConfig.credentials = awsCredentials;
    }

    // Create Athena client instance
    const athenaClient = new AthenaClient(athenaConfig);

    try {
        const requestParams = {
            QueryString: query,
            QueryExecutionContext: {
                Database: database
            }
        };
        
        // Add Catalog if specified
        if (process.env.ATHENA_CATALOGUE) {
            requestParams.QueryExecutionContext.Catalog = process.env.ATHENA_CATALOGUE;
        }
        
        // Add WorkGroup if specified (parameter takes precedence over environment variable)
        const effectiveWorkgroup = workgroup || process.env.ATHENA_WORKGROUP;
        if (effectiveWorkgroup) {
            // When using a workgroup, don't set ResultConfiguration
            // Let the workgroup's configuration handle it (avoids ManagedQueryResultsConfiguration conflict)
            requestParams.WorkGroup = effectiveWorkgroup;
            console.log(`[Athena] Using workgroup: ${effectiveWorkgroup}`);
        } else {
            // Validate S3 configuration exists
            if (!process.env.S3_ATHENA_BUCKET_NAME || !process.env.S3_ATHENA_PREFIX) {
                throw new Error(
                    'Athena query requires either a workgroup OR S3 output configuration. ' +
                    'Please provide a workgroup parameter or set S3_ATHENA_BUCKET_NAME and S3_ATHENA_PREFIX environment variables.'
                );
            }
            
            // Only set ResultConfiguration when no workgroup is specified
            requestParams.ResultConfiguration = {
                OutputLocation: `s3://${process.env.S3_ATHENA_BUCKET_NAME}/${process.env.S3_ATHENA_PREFIX}`
            };
        }
        
        // Start query execution
        const startQueryCommand = new StartQueryExecutionCommand(requestParams);

        const { QueryExecutionId } = await athenaClient.send(startQueryCommand);

        // Wait for query to complete
        const queryStatus = await waitForQueryCompletion(athenaClient, QueryExecutionId);

        if (queryStatus === 'FAILED' || queryStatus === 'CANCELLED') {
            throw new Error(`Query execution failed with status: ${queryStatus}`);
        }

        // Get query results
        const results = await getQueryResults(athenaClient, QueryExecutionId);
        return formatResults(results);

    } catch (error) {
        throw new Error(`Failed to query Glue table: ${error.message}`);
    }
}

/**
 * Waits for Athena query to complete
 * @private
 * @param {AthenaClient} athenaClient - Athena client instance
 * @param {string} queryExecutionId - ID of query execution to monitor
 * @returns {Promise<string>} Final query execution status
 * @throws {Error} If query fails, is cancelled, or times out
 */
async function waitForQueryCompletion(athenaClient, queryExecutionId) {
    for (let i = 0; i < MAX_RETRIES; i++) {
        const command = new GetQueryExecutionCommand({
            QueryExecutionId: queryExecutionId
        });

        const { QueryExecution } = await athenaClient.send(command);
        const status = QueryExecution.Status.State;

        if (status === 'SUCCEEDED') {
            return status;
        }

        if (status === 'FAILED' || status === 'CANCELLED') {
            throw new Error(`Query failed with status ${status}: ${QueryExecution.Status.StateChangeReason}`);
        }

        await new Promise(resolve => setTimeout(resolve, RETRY_INTERVAL_MS));
    }

    throw new Error('Query timed out');
}

/**
 * Gets query results from Athena
 * @private
 * @param {AthenaClient} athenaClient - Athena client instance
 * @param {string} queryExecutionId - ID of query execution to get results for
 * @returns {Promise<Object>} Raw query results from Athena
 */
async function getQueryResults(athenaClient, queryExecutionId) {
    const command = new GetQueryResultsCommand({
        QueryExecutionId: queryExecutionId
    });

    return await athenaClient.send(command);
}

/**
 * Formats Athena results into array of objects
 * @private
 * @param {Object} results - Raw results from Athena query
 * @returns {Array<Object>} Formatted array of objects where keys are column names
 */
function formatResults(results) {
    if (!results.ResultSet?.Rows) {
        return [];
    }

    const rows = results.ResultSet.Rows;
    if (rows.length < 2) {
        return [];
    }

    // Get headers from first row
    const headers = rows[0].Data.map(d => d.VarCharValue);

    // Map remaining rows to objects
    return rows.slice(1).map(row => {
        const obj = {};
        row.Data.forEach((data, index) => {
            obj[headers[index]] = data.VarCharValue;
        });
        return obj;
    });
}

module.exports = {
    queryGlueTable
};