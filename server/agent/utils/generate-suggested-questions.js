// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { z } = require('zod');
const { ChatPromptTemplate } = require('@langchain/core/prompts');
const { StructuredOutputParser } = require('@langchain/core/output_parsers');

const aiInterface = require('../../interfaces/AI_Interface');
const { createChangeQuestionsPrompt, createGeneralQuestionsPrompt } = require('../prompts/suggested-questions-prompt');
const { toPlainText } = require('./format-text');

/**
 * Generates suggested follow-up questions based on conversation context
 * @param {Array} messages - Conversation message history
 * @param {Object} currentResponse - The current response object
 * @param {string} responseType - Type of response ('general_response' or 'change_suggestion')
 * @returns {Promise<Array<Object>>} Array of 2-3 suggested questions with text and reasoning
 */
async function generateSuggestedQuestions(messages, currentResponse, responseType) {
    try {
        // Create output parser with Zod schema
        const outputParser = StructuredOutputParser.fromZodSchema(
            z.array(z.object({
                text: z.string().describe("Question text to display to the user"),
                reasoning: z.string().describe("Why this follow-up question is relevant based on the conversation")
            })).length(3)
        );

        let questionPrompt;
        
        if (responseType === 'change_suggestion') {
            // Strip markdown from explanation for cleaner prompt context
            const cleanExplanation = toPlainText(currentResponse.explanation);
            
            questionPrompt = createChangeQuestionsPrompt(
                cleanExplanation,
                currentResponse.breakdownSteps
            );
        } else {
            // Get recent conversation context (last 3 exchanges)
            const recentMessages = messages.slice(-6)
                .filter(msg => msg.type === 'human' || msg.type === 'ai')
                .map(msg => {
                    const cleanContent = toPlainText(msg.content || '');
                    return `${msg.type === 'human' ? 'User' : 'Assistant'}: ${cleanContent}`;
                })
                .join('\n');
            
            // Strip markdown from current response for cleaner prompt context
            const cleanResponse = toPlainText(currentResponse.message);
            const currentResponseText = cleanResponse.substring(0, 500) + '...';
            
            questionPrompt = createGeneralQuestionsPrompt(recentMessages, currentResponseText);
        }

        // Create prompt template
        const prompt = ChatPromptTemplate.fromMessages([
            ['human', `${questionPrompt}\n\nFormat instructions:\n{format_instructions}`]
        ]);

        // Use a slightly higher temperature for variety in questions
        const model = aiInterface.createLLMModel(0.7, 500);
        
        // Create chain with output parser
        const chain = prompt.pipe(model).pipe(outputParser);
        
        // Invoke chain
        const questions = await chain.invoke({
            format_instructions: outputParser.getFormatInstructions()
        });
        
        return questions;
        
    } catch (error) {
        console.error('Error generating suggested questions:', error);
        
        // Return empty array on error
        return [];
    }
}

module.exports = { generateSuggestedQuestions };
