// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Azure Key Vault connector for retrieving secrets using User-Assigned Managed Identity
 * Generic utility for accessing Azure Key Vault secrets
 */

require('dotenv').config();
const { SecretClient } = require('@azure/keyvault-secrets');
const { ManagedIdentityCredential, DefaultAzureCredential } = require('@azure/identity');

const keyVaultUrl = process.env.AZURE_KEY_VAULT_URL || '';
const userAssignedClientId = process.env.AZURE_USER_ASSIGNED_MI_CLIENT_ID;

/**
 * Get a value from Azure Key Vault using Managed Identity (production) or Service Principal (local)
 * @param {string} secretName - The name of the key vault entry to retrieve
 * @returns {Promise<string>} - The retrieved value
 */
async function getSecret(secretName) {
    if (!keyVaultUrl) {
        throw new Error('AZURE_KEY_VAULT_URL environment variable is required for Key Vault access');
    }

    const userAssignedClientId = process.env.AZURE_USER_ASSIGNED_MI_CLIENT_ID;

    let credential;
    if (userAssignedClientId) {
        // Production: Use User-Assigned Managed Identity ONLY (no fallback)
        console.log(`[KeyVault] Using User-Assigned Managed Identity to retrieve secret: ${secretName}`);
        credential = new ManagedIdentityCredential(userAssignedClientId);
    } else {
        // Local development: Use DefaultAzureCredential (tries service principal, CLI, etc.)
        console.log(`[KeyVault] Using DefaultAzureCredential for local development: ${secretName}`);
        credential = new DefaultAzureCredential();
    }

    const client = new SecretClient(keyVaultUrl, credential);
    const secret = await client.getSecret(secretName);
    console.log(`[KeyVault] Successfully retrieved secret: ${secretName}`);
    return secret.value;
}

/**
 * Check if Key Vault is configured and available
 * @returns {boolean} - True if Key Vault is configured
 */
function isConfigured() {
    return !!keyVaultUrl;
}

module.exports = {
    getSecret,
    isConfigured
};
