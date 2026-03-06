// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Parses JSON from AI response, handling markdown code blocks if present
 * @param {string} responseText - The raw response text from the AI
 * @returns {Object|null} Parsed JSON object or null if parsing fails
 */
function parseJsonResponse(responseText) {
    if (!responseText || typeof responseText !== 'string') {
        return null;
    }

    // First, try parsing as-is
    try {
        return JSON.parse(responseText);
    } catch (e) {
        // If direct parsing fails, try stripping markdown code blocks
    }

    // Remove markdown code blocks (```json ... ``` or ``` ... ```)
    let cleanedText = responseText.trim();
    
    // Match and extract content from code blocks
    const codeBlockPatterns = [
        /^```json\s*\n?([\s\S]*?)\n?```$/,  // ```json ... ```
        /^```\s*\n?([\s\S]*?)\n?```$/,      // ``` ... ```
    ];

    for (const pattern of codeBlockPatterns) {
        const match = cleanedText.match(pattern);
        if (match && match[1]) {
            cleanedText = match[1].trim();
            break;
        }
    }

    // Try parsing the cleaned text
    try {
        return JSON.parse(cleanedText);
    } catch (e) {
        console.error('Failed to parse JSON even after cleaning:', e);
        return null;
    }
}

module.exports = { parseJsonResponse };
