// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { generateSuggestedQuestions } = require('./generate-suggested-questions');
const { parseJsonResponse } = require('./parse-json-response');
const { contentToString } = require('./content-helpers');

/**
 * Processes agent result and determines response type
 * @param {Object} result - Agent invocation result with messages array
 * @returns {Promise<Object>} Structured response - either general_response or change_suggestion
 */
async function processAgentResponse(result) {
    // Find the last human message index to identify the current turn
    let lastHumanIndex = -1;
    for (let i = result.messages.length - 1; i >= 0; i--) {
        if (result.messages[i].type === 'human' || result.messages[i]._getType?.() === 'human') {
            lastHumanIndex = i;
            break;
        }
    }

    // Get only messages from the current turn (after the last human message)
    const currentTurnMessages = lastHumanIndex >= 0 
        ? result.messages.slice(lastHumanIndex + 1)
        : result.messages.slice(-10); // Fallback to last 10 if we can't find human message

    // Check if suggest_data_flow_changes tool was used in THIS turn
    const changeToolUsed = currentTurnMessages.some(msg => 
        msg.type === 'tool' && msg.name === 'suggest_data_flow_changes'
    );

    // Get the final AI response content and convert to string
    const rawContent = result.messages.at(-1)?.content;
    
    if (!rawContent) {
        throw new Error('No response received from agent');
    }
    
    const responseText = contentToString(rawContent);

    let parsedResponse;
    let responseType;

    // If change tool was used, extract the artifact directly from the tool message (bypasses agent reasoning)
    if (changeToolUsed) {
        const toolMessage = currentTurnMessages.filter(msg =>
            msg.type === 'tool' && msg.name === 'suggest_data_flow_changes'
        ).at(-1);

        if (toolMessage) {
            // Primary path: read the artifact property set by content_and_artifact response_format
            // Some LangChain versions store [content, artifact] as the artifact array — unwrap if needed
            let artifact = toolMessage.artifact;
            if (Array.isArray(artifact) && artifact.length === 2) {
                artifact = artifact[1];
            }

            if (artifact?.type === 'change_suggestion') {
                parsedResponse = artifact;
                responseType = 'change_suggestion';
                console.log('✓ Extracted change_suggestion from tool artifact (content_and_artifact)');
            } else {
                // Fallback: parse the tool message content as JSON
                console.warn('No artifact found on tool message, falling back to JSON parsing');
                const toolContent = contentToString(toolMessage.content);
                parsedResponse = parseJsonResponse(toolContent);

                // Some LangChain versions serialize [content, artifact] as a JSON array in content
                if (Array.isArray(parsedResponse) && parsedResponse.length === 2) {
                    parsedResponse = parsedResponse[1];
                }

                if (parsedResponse?.type === 'change_suggestion') {
                    responseType = 'change_suggestion';
                    console.log('✓ Parsed change_suggestion from tool message content (legacy path)');
                }
            }

            if (!parsedResponse) {
                console.error('Failed to extract change_suggestion from tool message');
                parsedResponse = {
                    type: 'general_response',
                    message: 'There was an issue processing the suggested changes. Please try your request again.',
                    suggestedQuestions: [],
                    requiresConfirmation: false
                };
                responseType = 'general_response';
            }
        } else {
            console.error('No tool message found');
            parsedResponse = {
                type: 'general_response',
                message: 'There was an issue processing the suggested changes. Please try your request again.',
                suggestedQuestions: [],
                requiresConfirmation: false
            };
            responseType = 'general_response';
        }
    }

    // For general responses, return Markdown text wrapped in structure
    if (!parsedResponse) {
        parsedResponse = {
            type: 'general_response',
            message: responseText, // Keep Markdown formatting for better readability
            suggestedQuestions: [],
            requiresConfirmation: false
        };
        responseType = 'general_response';
    }

    // Generate suggested questions based on conversation history
    const suggestedQuestions = await generateSuggestedQuestions(
        result.messages,
        parsedResponse,
        responseType
    );

    // Add suggested questions and timestamp to response
    parsedResponse.suggestedQuestions = suggestedQuestions;
    parsedResponse.timestamp = new Date().toISOString();

    return parsedResponse;
}

module.exports = { processAgentResponse };
