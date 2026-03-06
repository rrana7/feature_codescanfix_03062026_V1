// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Converts message content to string format
 * Handles both string content (AWS Bedrock) and array of content blocks (Anthropic/Azure AI Foundry)
 * 
 * @param {string|Array|Object} content - Message content in various formats
 * @returns {string} Content as string
 * 
 * Supported formats:
 * - String: Direct text content (AWS Bedrock format)
 * - Array: Content blocks with text field (Anthropic format)
 * - Object: Single content block or other object with text
 */
function contentToString(content) {
    // Handle null/undefined
    if (!content) {
        return '';
    }
    
    // String content (AWS Bedrock format)
    if (typeof content === 'string') {
        return content;
    }
    
    // Array of content blocks (Anthropic/Azure AI Foundry format)
    if (Array.isArray(content)) {
        return content
            .map(block => {
                if (typeof block === 'string') return block;
                if (block.type === 'text' && block.text) return block.text;
                if (block.text) return block.text;
                if (block.content) return contentToString(block.content); // Recursive handling
                return '';
            })
            .filter(text => text.length > 0)
            .join('');
    }
    
    // Object with text field
    if (typeof content === 'object') {
        if (content.type === 'text' && content.text) {
            return content.text;
        }
        if (content.text) {
            return content.text;
        }
        if (content.content) {
            return contentToString(content.content); // Recursive handling
        }
    }
    
    // Fallback: convert to string
    return String(content);
}

module.exports = {
    contentToString
};
