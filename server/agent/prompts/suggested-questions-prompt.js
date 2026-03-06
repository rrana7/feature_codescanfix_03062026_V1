// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Prompt template for generating suggested questions for change suggestions
 */
const CHANGE_QUESTIONS_PROMPT = `You are helping a user with data flow changes. Based on the change suggestion below, generate exactly 3 short, actionable follow-up prompts the user might want to use next.

NOTE: Do NOT suggest "apply/make these changes" - the user has accept/dismiss options in the UI for that.

Focus on:
- Testing and validation approaches
- Understanding impact on other flows/nodes
- Assessing data quality or performance implications
- Implementation details or prerequisites
- Debugging potential issues
- Related improvements or additional changes

PHRASING:
- Use question words: "How", "What", "Why", "Explain", "Which"
- Avoid: "Show me", "Can you show", "Display"
- Keep language business-friendly, not overly technical
- Use terms like "data flow", "transformation", "output" rather than technical jargon

Context:
Change explanation: {explanation}

Breakdown steps:
{breakdown_steps}

Generate exactly 3 prompts as a JSON array of objects. Each object must have:
- text: The prompt text (8-10 words maximum, specific to what was just discussed)
- reasoning: Why this follow-up is relevant based on the specific changes proposed (1 sentence)

Example format: [
  {{"text": "How will this impact downstream flows?", "reasoning": "Understanding dependencies is critical before making schema changes."}},
  {{"text": "What test data should I use?", "reasoning": "Validation requires appropriate test cases for the new logic."}},
  {{"text": "Should I add data quality checks?", "reasoning": "Additional validation ensures data integrity after transformations."}}
]

Return ONLY the JSON array, nothing else.`;

/**
 * Prompt template for generating suggested questions for general responses
 */
const GENERAL_QUESTIONS_PROMPT = `You are helping a user understand and work with data flows. Based on the recent conversation, generate exactly 3 contextual follow-up prompts specific to what was just discussed.

IMPORTANT RULES:
1. Make prompts SPECIFIC to the conversation - reference actual nodes, flows, or concepts that were discussed
2. If the response mentioned potential changes, improvements, or issues, at least ONE prompt MUST be an action to address them
   - Action examples: "Fix that SQL issue", "Add validation to that node", "Update the query accordingly", "Apply those improvements"
3. Prompts can be at the project level OR flow level depending on context
4. Focus areas:
   - Explaining specific logic, transformations, or configurations discussed
   - Questions about specific data inputs/outputs mentioned
   - Debugging specific issues identified
   - Assessing impact of specific changes discussed
   - Determining what changes are needed
   - Applying/making changes that were identified

PHRASING:
- Use question words: "How", "What", "Why", "Explain", "Which"
- Avoid: "Show me", "Can you show", "Display"
- Keep language business-friendly, not overly technical
- Use terms like "data flow", "transformation", "output" rather than technical jargon

Recent conversation:
{recent_conversation}

Current response: {current_response}

Generate exactly 3 prompts as a JSON array of objects. Each object must have:
- text: The prompt text (8-10 words maximum, specific and contextual to what was discussed)
- reasoning: Why this follow-up is relevant based on the specific conversation (1 sentence)

Example format: [
  {{"text": "Explain how the customer transform node works", "reasoning": "User may want to understand the specific transformation logic discussed."}},
  {{"text": "What data does the sales input provide?", "reasoning": "Understanding the source data structure is relevant to the query discussion."}},
  {{"text": "Which flows use the customer dimension table?", "reasoning": "Identifying dependencies helps assess the impact mentioned."}}
]

REMEMBER: Be specific - use actual node names, flow names, or concepts from the conversation, not generic terms.

Return ONLY the JSON array, nothing else.`;

/**
 * Creates a prompt for generating suggested questions for change suggestions
 * @param {string} explanation - The change explanation
 * @param {Array} breakdownSteps - Array of breakdown steps
 * @returns {string} Formatted prompt
 */
function createChangeQuestionsPrompt(explanation, breakdownSteps) {
    const stepsText = breakdownSteps?.map((step, i) => `${i + 1}. ${step.description}`).join('\n') || 'None';
    
    return CHANGE_QUESTIONS_PROMPT
        .replace('{explanation}', explanation)
        .replace('{breakdown_steps}', stepsText);
}

/**
 * Creates a prompt for generating suggested questions for general responses
 * @param {string} recentConversation - Recent conversation context
 * @param {string} currentResponse - The current response message
 * @returns {string} Formatted prompt
 */
function createGeneralQuestionsPrompt(recentConversation, currentResponse) {
    return GENERAL_QUESTIONS_PROMPT
        .replace('{recent_conversation}', recentConversation)
        .replace('{current_response}', currentResponse);
}

module.exports = {
    CHANGE_QUESTIONS_PROMPT,
    GENERAL_QUESTIONS_PROMPT,
    createChangeQuestionsPrompt,
    createGeneralQuestionsPrompt
};
