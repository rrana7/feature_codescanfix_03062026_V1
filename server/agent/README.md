# KLC AI Agent

This folder contains the conversational AI agent implementation for the KLC platform. The agent uses LangChain's React Agent architecture to provide intelligent assistance with data flow projects through natural conversation.

## Overview

The KLC AI Agent is a **pure agentic system** that automatically handles both general inquiries and change requests through intelligent tool selection. No manual classification needed - the agent reasons about user intent and selects appropriate tools to accomplish tasks.

## Architecture

```
agent/
├── tools/                             # LangChain tool definitions (9 tools)
│   ├── get-current-project.js         # Get current project context
│   ├── get-current-data-flow.js       # Get current data flow name
│   ├── list-data-flows.js             # List all flows in project
│   ├── get-data-flow.js               # Get specific flow by name (draft-aware!)
│   ├── get-data-flow-description.js   # Get AI descriptions from vector DB
│   ├── search-data-flows.js           # Semantic search across flows (RAG)
│   ├── search-knowledge-base.js       # Semantic search across KB content (RAG)
│   ├── get-execution-results.js       # Get flow test execution results
│   └── suggest-data-flow-changes.js   # Generate structured change suggestions
├── prompts/                            # Agent prompts and templates
│   ├── system-prompt.js               # Main agent system prompt (with Markdown guidance)
│   ├── change-suggestion-prompt.js    # Change suggestion template
│   └── suggested-questions-prompt.js  # Suggested questions template
├── utils/                              # Utility functions
│   ├── format-text.js                 # Text formatting (Markdown stripping, sanitization)
│   ├── parse-json-response.js         # Robust JSON parsing (handles code blocks)
│   ├── generate-suggested-questions.js # Generate contextual follow-up questions
│   ├── process-agent-response.js      # Process and format agent responses
│   ├── knowledge-base-sync.js         # Sync KB content to vector DB
│   └── vectordb-sync.js               # Sync flow descriptions to vector DB
├── agent.js                            # Main agent orchestration
└── README.md                           # This file
```

## Key Features

### 🤖 Automatic Response Classification
- **No manual classification step** - agent reasons about intent
- Detects change requests vs. general inquiries automatically
- Returns appropriate format based on detected intent
### 📝 Markdown Formatting
- **Rich text responses** - agent uses Markdown for better readability
- Bold for emphasis, bullets for lists, tables for structured data
- Code blocks for queries, inline code for node types/fields
- Change suggestion explanations use Markdown formatting
### 📝 Draft-Aware Tools
- Tools can see unsaved changes in data flows
- `get_data_flow` checks draft first, then database
- Ensures agent works with user's actual current state

### 🧠 Conversational Memory
- Persistent conversation threads with context
- Maintains project/flow context across messages
- Can reference previous interactions

### 🔧 Intelligent Tool Selection
- Agent autonomously decides which tools to use
- Can chain multiple tools (e.g., get_data_flow → suggest_data_flow_changes)
- Adapts based on available context

## Tools Overview

The agent has access to 8 specialized tools:

### Information Tools

#### get-current-project
Retrieves the current project context (name and version) from conversation state.

**Parameters:** None (uses `config.configurable`)

**Returns:** Current project name and version, or message if not set

---

#### get-current-data-flow
Retrieves the current data flow name the user is viewing/working with.

**Parameters:** None (uses `config.configurable`)

**Returns:** Current data flow name, or message if not set

---

#### list-data-flows
Lists all data flows in a specific project.

**Required Parameters:**
- `project_name` - Project name
- `project_version` - Project version

**Returns:** Array of flows with names, descriptions, types, and node counts

---

#### get-data-flow
Retrieves detailed information about a specific data flow by exact name. **Draft-aware** - returns unsaved changes if available!

**Required Parameters:**
- `project_name` - Project name
- `project_version` - Project version
- `data_flow_name` - Exact name of the flow

**Returns:**
- Flow metadata (name, description, type, execution engine)
- Environment variables
- All nodes (ID, type, alias, description)
- All edges (connections between nodes)
- Counts and `fromDraft` indicator

---

#### get-data-flow-description
Retrieves AI-generated descriptions of a data flow from the vector database (RAG).

**Required Parameters:**
- `project_name` - Project name
- `project_version` - Project version
- `data_flow_name` - Exact name of the flow

**Returns:** Business, technical, and functional descriptions with similarity scores

---

#### search-data-flows
Performs semantic search over data flows using vector embeddings (RAG). Uses multi-aspect indexing for better matching.

**Use when:** You don't know the exact flow name and need to discover flows by functionality or description.

**Required Parameters:**
- `query` - Search query describing what to find
- `project_name` - Project to search within
- `project_version` - Project version

**Optional Parameters:**
- `limit` - Max results (default: 3)

**Returns:** Ranked list of matching flows with full details

---

#### get-execution-results
Retrieves results from the most recent data flow test execution.

**Parameters:** None (uses `config.configurable.execution_results`)

**Returns:** Summary of execution results per node including:
- Node ID, alias, success status
- Row counts (original and displayed)
- Headers and sample data
- Truncation indicator

---

### Action Tool

#### suggest-data-flow-changes
Generates specific, actionable change suggestions for modifying data flows. **Draft-aware** - automatically uses unsaved changes if available.

**Required Parameters:**
- `project_name` - Project name
- `project_version` - Project version
- `data_flow_name` - Name of the data flow to modify
- `change_request` - Detailed description of desired changes

**Returns:**
- `type: 'change_suggestion'`
- `explanation` - Overview of changes
- `breakdownSteps` - High-level steps (one per node being modified)
- `changes` - Specific property changes with current/new values and reasoning
- `edges` - New connections to create (if adding nodes)
- `suggestedQuestions` - 3 contextual follow-up questions
- `requiresConfirmation: true`
- Flow metadata (name, project, version)

## Usage

```javascript
const agent = require('./agent/agent');

// General inquiry - agent automatically handles it
const response1 = await agent.getChatResponse(
    'thread-123', 
    'What data flows are available?',
    { 
        project_name: 'My Project', 
        project_version: '1.0' 
    }
);

console.log(response1.type);     // 'general_response'
console.log(response1.message);  // Plain text response

// Change request - agent detects and returns structured changes
const response2 = await agent.getChatResponse(
    'thread-123',
    'Change the query to filter by active customers only',
    {
        project_name: 'My Project',
        project_version: '1.0',
        data_flow_name: 'Customer Processing',
        draft_data_flow: { /* unsaved changes */ }
    }
);

console.log(response2.type);        // 'change_suggestion'
console.log(response2.explanation); // Overview of changes
console.log(response2.changes);     // Array of specific modifications

// With execution results
const response3 = await agent.getChatResponse(
    'thread-123',
    'What data was produced?',
    {
        project_name: 'My Project',
        project_version: '1.0',
        execution_results: { /* execution data */ }
    }
);

// Cleanup when done
await agent.cleanup();
```

## Response Formats

The agent returns one of two response types based on user intent:

### General Response

Returned for informational queries, searches, explanations, and summaries.

```javascript
{
    type: 'general_response',
    message: 'The response text with **Markdown** formatting for readability',
    suggestedQuestions: [],  // Currently not generated
    requiresConfirmation: false,
    timestamp: '2025-11-18T...'
}
```

**Note**: The message field contains Markdown formatting (bold, bullets, tables, etc.).

**Example queries:**
- "What does this flow do?"
- "List all flows in the project"
- "Find flows that process customer data"
- "Show me execution results"

---

### Change Suggestion Response

Returned when user requests modifications to a data flow. Contains structured, actionable changes.

```javascript
{
    type: 'change_suggestion',
    explanation: 'Detailed overview with **Markdown formatting** (bold, bullets, etc.)',
    breakdownSteps: [
        { 
            nodeId: 'dndnode_5', 
            stepNumber: 1, 
            description: 'Modify customer query to filter active customers only' 
        }
    ],
    changes: [
        {
            nodeId: 'dndnode_5',
            nodeType: 'sql-query',
            nodeName: 'Customer Query',
            changeType: 'modify',  // 'modify', 'add', 'remove', or 'configure'
            property: 'queryText',
            currentValue: 'SELECT * FROM customers',
            newValue: 'SELECT * FROM customers WHERE status = \'active\'',
            reasoning: 'Filter to only include active customers as requested',
            stepNumber: 1
        }
    ],
    edges: [
        // Only present if adding new nodes
        {
            sourceNodeId: 'dndnode_1',
            sourceNodeAlias: 'Input Data',
            targetNodeId: 'dndnode_2',
            targetNodeAlias: 'New Transform',
            reasoning: 'Connect input to new transformation node'
        }
    ],
    suggestedQuestions: [
        { 
            text: 'Would you like to add additional filters?', 
            reasoning: 'User may want to refine filtering criteria' 
        },
        { 
            text: 'Should we add validation for the status field?', 
            reasoning: 'Ensures data quality' 
        },
        { 
            text: 'Do you want to see the execution results after applying these changes?', 
            reasoning: 'User can verify changes work as expected' 
        }
    ],
    requiresConfirmation: true,
    dataFlowName: 'Customer Processing',
    projectName: 'My Project',
    projectVersion: '1.0',
    timestamp: '2025-11-18T...'
}
```

**Example queries:**
- "Change the query to filter active customers"
- "Add a transformation to calculate totals"
- "Remove the duplicate check"
- "Update the join condition"
- "Fix the SQL syntax error"

---

## How the Agent Works

The agent uses intelligent reasoning to determine response type:

### General Inquiry Flow
```
User: "What does this flow do?"
  ↓
Agent analyzes intent (informational query)
  ↓
Agent calls get_data_flow tool
  ↓
Agent synthesizes plain text response
  ↓
Returns: { type: 'general_response', message: '...', ... }
```

### Change Request Flow
```
User: "Change the query to filter active customers"
  ↓
Agent detects change keywords (change, modify, update, add, remove, fix)
  ↓
Agent calls get_data_flow (returns draft if available!)
  ↓
Agent calls suggest_data_flow_changes with flow structure
  ↓
Tool generates structured changes
  ↓
Returns: { type: 'change_suggestion', changes: [...], ... }
```

**No manual classification needed** - the agent's reasoning and tool selection handles everything automatically!

## Adding New Tools

To extend the agent with new capabilities:

### 1. Create Tool File

Create `tools/my-new-tool.js`:

```javascript
// © 2025 KPMG LLP...
// Confidential information...

'use strict';

// External dependencies
const { tool } = require('@langchain/core/tools');
const { z } = require('zod');

// Internal dependencies
const myInterface = require('../../interfaces/My_Interface');

// ============================================================================
// Tool Definition
// ============================================================================

/**
 * Creates the my new tool
 * @returns {Object} Configured tool for doing something
 */
function createMyNewTool() {
    return tool(
        async ({ param1, param2 }, config) => {
            try {
                // Access runtime context if needed
                const contextValue = config?.configurable?.my_context_value;
                
                // Tool logic here
                const result = await myInterface.doSomething(param1, param2);
                
                // Return as JSON string for complex objects
                return JSON.stringify(result, null, 2);
                
            } catch (error) {
                console.error('Error in my_new_tool:', error);
                return `Error: ${error.message}`;
            }
        },
        {
            name: 'my_new_tool',
            description: `Clear description of what the tool does and when to use it.
            
                Use this tool when:
                - Specific scenario 1
                - Specific scenario 2
                
                DO NOT use when:
                - Wrong scenario
                
                Input Parameters:
                - param1: Description of param1 (required)
                - param2: Description of param2 (optional)
                
                Output: Description of what the tool returns`,
            schema: z.object({
                param1: z.string().describe('Detailed param1 description'),
                param2: z.number().optional().describe('Detailed param2 description')
            })
        }
    );
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Helper function description
 * @param {*} data - Input data
 * @returns {*} Processed data
 */
function helperFunction(data) {
    // Processing logic
    return processedData;
}

module.exports = { createMyNewTool };
```

### 2. Import Tool in Agent

In `agent.js`:

```javascript
// Add import
const { createMyNewTool } = require('./tools/my-new-tool');

// Add to tools array
const tools = [
    createGetCurrentProjectTool(),
    createGetCurrentDataFlowTool(),
    // ... other tools ...
    createMyNewTool(),  // Add here
];
```

### 3. Update System Prompt (Optional)

If the tool needs special guidance, update `prompts/system-prompt.js`:

```javascript
Available Tools:
- my_new_tool: Brief description of when to use
```

### Best Practices

✅ **File Organization**: Tool definition first (top of file), helper functions after, exports last
✅ **Section Headers**: Use `// ===... Tool Definition ===...` and `// ===... Helper Functions ===...`
✅ **Helper Functions**: Extract complex logic into helpers below tool definition
✅ **Error Handling**: Always wrap in try-catch, return helpful error messages
✅ **Context Access**: Use `config?.configurable` to access runtime context
✅ **Return Format**: Return JSON strings for structured data, Markdown for rich text
✅ **Clear Descriptions**: Help the LLM understand when and how to use the tool
✅ **Zod Schemas**: Provide detailed parameter descriptions for better tool usage
✅ **No Query Compression**: Trust LLM to generate concise queries naturally

---

## Migration from langchainFunctions.js

The agent replaces the old classification-based system:

### Before
```javascript
// Manual classification
const classification = await classifyUserPrompt(message);

if (classification.isChangeRequest) {
    return await generateChangeResponse(...);
} else {
    return await generateGeneralResponse(...);
}
```

### After
```javascript
// Agent handles everything
return await agent.getChatResponse(threadId, message, context);
```

### Benefits of Pure Agentic Approach

✅ **Automatic classification** - No manual prompt analysis
✅ **Tool-based architecture** - Easy to extend
✅ **Unified interface** - Single entry point
✅ **Better reasoning** - LLM decides tool usage
✅ **Less code** - ~200 lines of routing logic eliminated
✅ **More maintainable** - Logic in tools and prompts

The old `getChatResponse()` and `classifyQueryScope()` functions in `langchainFunctions.js` can now be safely removed.

---

## Common Issues & Solutions

### Issue: Agent returns plain text for change requests
**Cause**: Agent didn't detect change intent
**Solution**: Use explicit change keywords (change, modify, update, add, remove, fix, alter)

### Issue: Agent returns JSON for general inquiries  
**Cause**: Agent incorrectly detected change intent
**Solution**: Review system prompt, ensure clear guidelines

### Issue: Change suggestions don't reflect unsaved changes
**Cause**: Frontend not sending `draft_data_flow` in context
**Solution**: Verify ChatBox.vue sends draft when hasUnsavedChanges is true

### Issue: "No response received from agent"
**Cause**: Agent invocation failed or returned empty messages
**Solution**: Check console logs, verify LLM configuration, check AWS credentials

### Issue: Low similarity scores in search
**Cause**: Asymmetric embeddings naturally have lower scores
**Solution**: Lower threshold to 0.35-0.40, verify using correct embedding model

---

## Performance Considerations

- **Vector DB**: Connection pooled and reused across requests
- **Agent Memory**: Persistent threads via MemorySaver (in-memory)
- **Tool Caching**: Tools created once at initialization
- **Draft Checking**: Lightweight - checks context first before DB query

---

## Security Notes

- Agent has read-only access to data flows (no direct DB writes)
- Change suggestions require user confirmation before application
- All changes go through validation in frontend before execution
- Context data (drafts, execution results) validated before passing to agent
- AWS credentials managed via environment variables or IAM roles

## Environment Variables

### LLM Configuration
- `AI_LLM_TYPE` - Model type (default: 'bedrock')
- `AI_LLM_NAME` - Model name (e.g., 'us.anthropic.claude-sonnet-4-5-...')
- `AI_AGENT_TEMPERATURE` - LLM temperature (default: 0.0 for deterministic responses)
- `AI_AGENT_MAX_TOKENS` - Maximum tokens for responses (default: 10000)

### Embedding Model Configuration
- `AI_EMBED_MODEL_TYPE` - Embedding model type (default: 'bedrock')
- `AI_EMBED_MODEL_NAME` - Embedding model name (e.g., 'cohere.embed-english-v3')
- `AI_VECT_DB_LENGTH` - Vector dimension (1024 for Cohere v3, 1536 for Titan v1)

### RAG Search Configuration
- `AI_RAG_SEARCH_SIMILARITY_THRESHOLD` - **Required** - Minimum similarity score (0-1)
  - Recommended: 0.35-0.40 for asymmetric embeddings (Cohere)
  - Higher values = stricter matching
- `AI_RAG_SEARCH_DEBUG_TOOLS` - Enable debug logging ('yes'/'no')
  - Shows query details, embedding info, similarity scores

---

## Draft-Aware Architecture

A critical feature of the agent is **draft awareness** - the ability to work with unsaved changes.

### How It Works

1. **Frontend Detects Draft**
   - Checks if user has unsaved changes in current data flow
   - If draft exists, includes `draft_data_flow` in context

2. **Agent Receives Context**
   - Context passed to agent via `config.configurable`
   - Available to all tools at runtime

3. **Tools Check Draft First**
   - `get_data_flow` tool checks `config.configurable.draft_data_flow`
   - If draft matches requested flow, returns draft data
   - Otherwise, queries database
   - Returns `fromDraft: true/false` indicator

4. **Change Suggestions Use Draft**
   - Agent calls `get_data_flow` first (gets draft if available)
   - Passes flow structure to `suggest_data_flow_changes`
   - Suggestions based on actual current state, not stale DB data

### Benefits

✅ Agent sees user's work-in-progress
✅ No confusion between saved and unsaved state
✅ Accurate responses about current flow structure
✅ Change suggestions based on actual current configuration

---

## Multi-Aspect RAG Strategy

The semantic search uses **multi-aspect indexing** to improve accuracy:

### Three Description Types

1. **Business Descriptions**
   - Focus: WHAT and WHY
   - Content: Business purpose, outcomes, KYC compliance
   - Example: "Customer onboarding flow that verifies identity and checks eligibility"

2. **Technical Descriptions**
   - Focus: HOW
   - Content: File names, field names, transformations, joins, data types
   - Example: "Reads customers.csv, joins with accounts table on customer_id, filters active status"

3. **Functional Descriptions**
   - Focus: PROCESS
   - Content: Step-by-step operations, data flow sequence
   - Example: "1) Load customer data 2) Validate fields 3) Join with accounts 4) Output enriched records"

### How Search Works

- Each data flow has **3 embeddings** (one per description type)
- Search returns best matching aspect per flow
- Final ranking by highest similarity across all aspects
- Improves relevance for different query styles

---

## Asymmetric Embeddings

The system uses **asymmetric embeddings** (Cohere Embed v3):

### What Are Asymmetric Embeddings?

- Different modes for documents vs. queries
- **Documents**: Embedded with `embedDocuments` (search_document mode)
- **Queries**: Embedded with `embedQuery` (search_query mode)
- Optimized for document retrieval scenarios

### Similarity Score Expectations

Unlike symmetric embeddings, scores are generally **lower**:

- **Exact match**: ~0.65
- **Good match**: 0.40-0.60
- **Fair match**: 0.30-0.40
- **Poor match**: <0.30

**Recommended threshold**: 0.35-0.40 (adjust based on your data)

### Why Use Asymmetric?

✅ Better relevance for search scenarios
✅ Handles semantic gap between query and document
✅ More robust to query phrasing variations
✅ Industry standard for RAG applications

---

## Utility Functions

### parse-json-response.js

Robust JSON parser that handles AI responses wrapped in markdown code blocks:

```javascript
const { parseJsonResponse } = require('./utils/parse-json-response');

const json = parseJsonResponse(aiResponse);
// Handles: plain JSON, ```json ... ```, or ``` ... ```
```

**Why needed**: AI models sometimes wrap JSON in code blocks despite instructions not to. This utility strips them automatically before parsing.

### format-text.js

Text sanitization utilities for preparing content for prompts:

```javascript
const { toPlainText } = require('./utils/format-text');

const cleanText = toPlainText(markdownText);
// Strips: code blocks, bold, italic, links, lists, etc.
// Escapes: curly braces ({ → {{, } → }}) for ChatPromptTemplate safety
```

**Why needed**: When passing agent responses to other prompts (e.g., generating suggested questions), Markdown syntax can confuse the LLM. Additionally, unescaped curly braces cause ChatPromptTemplate variable errors.

### generate-suggested-questions.js

Generates contextual follow-up questions based on conversation:

```javascript
const { generateSuggestedQuestions } = require('./utils/generate-suggested-questions');

const questions = await generateSuggestedQuestions(
    currentResponse,
    conversationHistory,
    projectContext
);
```

Automatically sanitizes Markdown from inputs before passing to LLM.

### process-agent-response.js

Processes raw agent output into standardized response format:

```javascript
const { processAgentResponse } = require('./utils/process-agent-response');

const response = await processAgentResponse(agentOutput, context);
// Returns: { type, message/changes, timestamp, ... }
```

Handles both general responses (Markdown text) and change suggestions (JSON), using `parseJsonResponse` for robust parsing.

---
