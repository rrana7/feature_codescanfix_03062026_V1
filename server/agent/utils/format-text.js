// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Utility functions for formatting agent responses
 * These are optional - callers can choose how to format responses
 */

/**
 * Strip markdown formatting for plain text display
 * Use this if you need plain text output (e.g., CLI, SMS, voice, or LLM prompts)
 * @param {string} text - Markdown text
 * @returns {string} Plain text without markdown
 */
function toPlainText(text) {
    if (!text || typeof text !== 'string') {
        return '';
    }

    return text
        // Remove code blocks (```code```)
        .replace(/```[\s\S]*?```/g, '')
        // Remove inline code (`code`)
        .replace(/`([^`]+)`/g, '$1')
        // Remove bold (**text** or __text__)
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        // Remove italic (*text* or _text_)
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/_([^_]+)_/g, '$1')
        // Remove headers (# Header)
        .replace(/^#{1,6}\s+/gm, '')
        // Remove horizontal rules (---, ***, ___)
        .replace(/^[-*_]{3,}$/gm, '')
        // Remove links [text](url)
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        // Remove images ![alt](url)
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
        // Remove blockquotes (> text)
        .replace(/^>\s+/gm, '')
        // Remove list markers (-, *, +, 1.)
        .replace(/^[\s]*[-*+]\s+/gm, '')
        .replace(/^[\s]*\d+\.\s+/gm, '')
        // Escape curly braces to prevent template variable issues
        .replace(/\{/g, '{{')
        .replace(/\}/g, '}}')
        // Clean up excessive newlines
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/**
 * Truncate text to a maximum length
 * Use this for previews or when you have character limits
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @param {string} suffix - Suffix to add if truncated (default: '...')
 * @returns {string} Truncated text
 */
function truncate(text, maxLength = 500, suffix = '...') {
    if (text.length <= maxLength) {
        return text;
    }
    return text.substring(0, maxLength - suffix.length).trim() + suffix;
}

module.exports = {
    toPlainText,
    truncate
};
