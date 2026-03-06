// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { STSClient, AssumeRoleCommand } = require('@aws-sdk/client-sts');

/**
 * Assumes a cross-account role using AWS STS and returns temporary credentials
 * 
 * @param {Object} baseCredentials - Base AWS credentials (accessKeyId, secretAccessKey, sessionToken)
 * @param {string} roleArn - The ARN of the role to assume
 * @param {string} sessionName - A unique session name for the role session
 * @param {number} durationSeconds - Duration of the session in seconds (default: 3600)
 * @returns {Promise<Object>} - Temporary credentials for the assumed role
 */
async function assumeCrossAccountRole(baseCredentials, roleArn, sessionName = 'KLC-CrossAccount-Session', durationSeconds = 3600) {
    const region = process.env.REGION || 'us-east-1';
    
    // Configure STS client
    const stsConfig = { region };
    if (baseCredentials) {
        stsConfig.credentials = baseCredentials;
    }
    
    const stsClient = new STSClient(stsConfig);
    
    try {
        const assumeRoleCommand = new AssumeRoleCommand({
            RoleArn: roleArn,
            RoleSessionName: sessionName,
            DurationSeconds: durationSeconds
        });
        
        const response = await stsClient.send(assumeRoleCommand);
        
        // Return credentials in the format expected by AWS SDK
        return {
            accessKeyId: response.Credentials.AccessKeyId,
            secretAccessKey: response.Credentials.SecretAccessKey,
            sessionToken: response.Credentials.SessionToken,
            expiration: response.Credentials.Expiration
        };
        
    } catch (error) {
        throw new Error(`Failed to assume cross-account role ${roleArn}: ${error.message}`);
    }
}

/**
 * Gets the appropriate credentials for S3 operations, assuming cross-account role if specified
 * 
 * @param {Object} baseCredentials - Base AWS credentials
 * @param {string} crossAccountRoleArn - Optional cross-account role ARN
 * @returns {Promise<Object>} - Credentials to use for AWS operations
 */
async function getS3Credentials(baseCredentials, crossAccountRoleArn) {
    if (crossAccountRoleArn) {
        // Generate unique session name with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const sessionName = `KLC-S3-Session-${timestamp}`;
        
        return await assumeCrossAccountRole(baseCredentials, crossAccountRoleArn, sessionName);
    }
    
    // Return base credentials if no cross-account role specified
    return baseCredentials;
}

module.exports = {
    assumeCrossAccountRole,
    getS3Credentials
};