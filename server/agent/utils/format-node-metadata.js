// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Formats node metadata into a concise markdown reference for the system prompt
 * This provides the AI with all necessary node type information without requiring tool calls
 */

/**
 * Generate formatted node metadata reference for system prompt
 * @returns {string} Markdown-formatted metadata reference
 */
function generateNodeMetadataReference() {
    try {
        const path = require('path');
        const fs = require('fs');
        
        // Load metadata files
        const examples = require('../../data/nodePropertyExamples.json');
        // Use build location if exists (container), otherwise use src location (dev)
        const allowableConditionOperators = fs.existsSync(path.join(__dirname, '../../data/allowableConditionOperators.json')) 
            ? require('../../data/allowableConditionOperators.json') 
            : require('../../../src/data/allowableConditionOperators.json');
        const allowableJoinTypes = fs.existsSync(path.join(__dirname, '../../data/allowableJoinTypes.json')) 
            ? require('../../data/allowableJoinTypes.json') 
            : require('../../../src/data/allowableJoinTypes.json');
        const allowableFileTypesInput = fs.existsSync(path.join(__dirname, '../../data/allowableFileTypesInput.json')) 
            ? require('../../data/allowableFileTypesInput.json') 
            : require('../../../src/data/allowableFileTypesInput.json');
        const allowableFileTypesOutput = fs.existsSync(path.join(__dirname, '../../data/allowableFileTypesOutput.json')) 
            ? require('../../data/allowableFileTypesOutput.json') 
            : require('../../../src/data/allowableFileTypesOutput.json');
        const { getAllowableFileSources } = require('../../data/allowableFileSources.js');
        const allowableServiceTypes = fs.existsSync(path.join(__dirname, '../../data/allowableServiceTypes.json')) 
            ? require('../../data/allowableServiceTypes.json') 
            : require('../../../src/data/allowableServiceTypes.json');
        const allowableConnectionTypes = fs.existsSync(path.join(__dirname, '../../data/allowableConnectionTypes.json')) 
            ? require('../../data/allowableConnectionTypes.json') 
            : require('../../../src/data/allowableConnectionTypes.json');

        // Get cloud platform from environment (defaults to AWS)
        const storageProvider = (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase();
        const allowableFileSources = getAllowableFileSources(storageProvider);

        let reference = `
## Node Types Reference

### Available Node Types

**Input Nodes:**
- \`input-file\`: File Input Node - Read data from CSV, JSON, Parquet, XML, Excel (XLSX/XLSM), Word (DOCX), or PDF files (local or S3)
- \`input-database\`: Database Input Node - Query data from databases (AWS Glue, Azure Synapse, Azure Fabric Lakehouse, PostgreSQL, Redshift, SQLite)

**Output Nodes:**
- \`output-file\`: File Output Node - Write data to CSV, JSON, Parquet, XML, or Excel (XLSX) files (local or S3). Excel output supports named sheets and multi-sheet workbooks.
- \`output-database\`: Database Output Node - Write data to database tables

**Transformation Nodes (ETL only):**
- \`sql-query\`: SQL Query Node - Execute SQL queries to filter, aggregate, or transform data
- \`data-transform\`: Data Transform Node - Map and transform columns with expressions
- \`data-merge\`: Data Merge Node - Join EXACTLY TWO datasets using one of 4 strategies: inner, left, right, outer (NOT "inner join", "left join" - just "inner", "left", etc.)
  - **CRITICAL**: Can ONLY connect to EXACTLY 2 input nodes (no more, no less)
  - **For 3+ tables**: Create multiple data-merge nodes in sequence (e.g., merge A+B → result1, then merge result1+C)
  - **Valid mergeStrategy values**: "inner", "left", "right", "outer" (these are the ONLY 4 allowed values)
- \`data-filter\`: Data Filter Node - Filter rows based on conditions
- \`data-purge\`: Data Purge Node - Remove temporary data from previous nodes (ONE purge node per target - 1:1 relationship)

**Control Nodes:**
- \`pre-condition\`: Pre-Condition Node - Validate data before processing (Rules only)
- \`decision-table\`: Decision Table Node - Apply business rules via decision tables
- \`process\`: Process Node - Container for business logic (Rules only)

**Service Nodes (ETL only):**
- \`replicate-file\`: File Replicate Node - Copy files between S3 locations
- \`invoke-service\`: Invoke Service Node - Call data flows, custom functions, or APIs

### Node Structure

Every node must follow this structure:
\`\`\`json
{
  "id": "dndnode_X",
  "type": "node-type-key",
  "position": { "x": number, "y": number },
  "data": {
    "props": {
      "name": "string",
      "alias": "string",
      "description": "string",
      "validated": true,
      // ... node-specific properties
    }
  }
}
\`\`\`

### Common Required Properties

All nodes require:
- \`name\`: Human-readable node name
- \`alias\`: Unique SQL-safe identifier (alphanumeric + underscore only)
- \`description\`: Node documentation
- \`validated\`: Always set to \`true\`

Nodes with upstream dependencies also require:
- \`sourceName\`: Object referencing the source node: \`{ "id": "dndnode_X", "name": "...", "alias": "..." }\`

### Critical Property Dependencies

**File Source Operations (input-file nodes):**
- When \`fileSource\` = \`"local"\`:
  - \`fileName\`: REQUIRED - Display name of uploaded file (actual file data stored in \`fileData\` property)
  - \`fileData\`: REQUIRED - Object containing the actual file content (headers and rows)
- When \`fileSource\` = \`"s3"\`:
  - \`s3BucketName\`: REQUIRED
  - \`s3FilePath\`: REQUIRED - Full path including file name (e.g., "input/customers/customers.csv") for specific file, or folder path (e.g., "input/customers/") to read all files in folder
  - \`s3Credentials\`: Optional (can inherit from other nodes with same bucket)
  - Note: Do NOT use \`fileName\` property for S3 files - the file name is part of \`s3FilePath\`

**File Target Operations (output-file nodes):**
- When \`fileTarget\` = \`"s3"\`:
  - \`s3BucketName\`: REQUIRED
  - \`fileName\`: REQUIRED - Name for the generated output file
  - \`s3FilePath\`: Optional - Folder path (defaults to root)

**Database Operations:**
- When \`client\` = \`"glue"\`:
  - \`credentials\`: REQUIRED
  - \`database\`: REQUIRED
  - \`table\`: REQUIRED (for input-database)
  - \`queryText\`: NOT used
- When \`client\` ≠ \`"glue"\`:
  - \`connection\`: REQUIRED
  - \`queryText\`: REQUIRED (SQL query)

**File Types:**
- When \`fileType\` = \`"delimited"\` (CSV, TSV, etc.):
  - \`fileDelimiter\`: REQUIRED (e.g., ",", "|", "\\t")
  - \`fileHasHeaders\`: REQUIRED ("yes" or "no", default: "yes")
- When \`fileType\` = \`"xlsx"\` or \`"xlsm"\`:
  - \`excelSheetName\`: Optional (defaults to first sheet)
  - \`fileHasHeaders\`: REQUIRED ("yes" or "no", default: "yes")
- When \`fileType\` = \`"docx"\` (Word) or \`"pdf"\`:
  - **CRITICAL - Use Data Store Metadata**: If the file comes from a data store, ALWAYS use \`search_data_store\` tool FIRST to get \`file_metadata\`
    - The \`file_metadata\` field contains AI-analyzed document structure with optimal settings:
      * \`recommendedTableIndex\`: Pre-analyzed correct table to extract
      * \`hasHeaders\`: Whether the table has headers (use for \`fileHasHeaders\`)
      * \`hasFooterRows\`: Whether the table has footer rows with totals
      * \`recommendedFileRowLimit\`: Optimal row limit to exclude footers
      * \`reasoning\`: Explanation of why these settings were recommended
    - **ALWAYS prefer file_metadata recommendations over guessing** - these are pre-analyzed by LLM during upload
  - \`documentTableIndex\`: REQUIRED (0-indexed numeric string indicating which table to extract from document, e.g., "0" for first table, "1" for second table, default: "0")
    - **If file_metadata available**: Use \`file_metadata.recommendedTableIndex\` value converted to string
    - **If file_metadata NOT available** (non-data-store files): Use default "0"
  - \`fileHasHeaders\`: REQUIRED ("yes" or "no", indicates if the extracted table has headers, default: "yes")
    - **If file_metadata available**: Use "yes" if \`file_metadata.hasHeaders\` is true, "no" otherwise
    - **If file_metadata NOT available** (non-data-store files): Use default "yes"
  - \`fileRowLimit\`: Optional (exclude specific number of rows from end of table)
    - **If file_metadata available**: Use \`file_metadata.recommendedFileRowLimit\` converted to string if \`file_metadata.hasFooterRows\` is true
    - **If file_metadata NOT available** (non-data-store files): Leave empty/null (do not set)

**Service Invocation:**
- When \`serviceType\` = \`"dataflow"\`:
  - \`dataFlowName\`, \`dataFlowS3BucketName\`, \`dataFlowS3FilePath\`: REQUIRED
- When \`serviceType\` = \`"function"\`:
  - \`functionType\`, \`functionName\`: REQUIRED
- When \`serviceType\` = \`"api"\`:
  - \`endpoint\`, \`requestType\`: REQUIRED
  - \`requestBody\`, \`contentType\`, \`responsePath\`: Optional

### Allowable Values

**Join Types (\`joinType\`):**
${allowableJoinTypes.map(j => `- \`"${j.value}"\`: ${j.title}`).join('\n')}

**Condition Operators (\`operator\`):**
${allowableConditionOperators.map(o => `- \`"${o.value}"\`: ${o.name}`).join('\n')}

**File Types - Input (\`fileType\` for input-file):**
${allowableFileTypesInput.map(f => `- \`"${f.value}"\`: ${f.title}`).join('\n')}

**File Types - Output (\`fileType\` for output-file):**
${allowableFileTypesOutput.map(f => `- \`"${f.value}"\`: ${f.title}`).join('\n')}

**File Sources/Targets (\`fileSource\`, \`fileTarget\`):**
${allowableFileSources.map(s => `- \`"${s.value}"\`: ${s.title}`).join('\n')}

**Service Types (\`serviceType\`):**
${allowableServiceTypes.map(s => `- \`"${s.value}"\`: ${s.title}`).join('\n')}

**Database Clients (\`client\`):**
${allowableConnectionTypes.map(c => `- \`"${c.value}"\`: ${c.title}`).join('\n')}

### Complex Property Examples

**columnMapping (data-transform):**

Valid dataTypes: **'string', 'numeric', 'boolean', 'date'** (NOT 'decimal', 'int', 'varchar', etc.)

For numeric types with precision (like DECIMAL(18,2)):
- Set \`dataType\` to \`"numeric"\`
- Set \`dataLength\` to total digits (e.g., \`"18"\`)
- Set \`dataPrecision\` to decimal places (e.g., \`"2"\`)
- The transform should use CAST/CONVERT without specifying precision in SQL

Column mapping structure:
- \`source\`: Source column name
- \`target\`: Target column name
- \`transform\`: SQL expression (use [column_name] for column references) or null for direct copy
- \`dataType\`: One of: 'string', 'numeric', 'boolean', 'date'
- \`dataLength\`: For numeric: total digits, for string: max length (empty string if not applicable)
- \`dataPrecision\`: For numeric: decimal places (empty string if not applicable)
- \`include\`: Boolean - whether to include this column in output
- \`existing\`: Boolean - whether this is an existing column (true) or new/transformed (false)

\`\`\`json
${JSON.stringify(examples.complexProperties.columnMapping.example, null, 2)}
\`\`\`

**sourceName (output nodes):**
\`\`\`json
${JSON.stringify(examples.complexProperties.sourceName.example, null, 2)}
\`\`\`

**targetNode (data-purge):**
\`\`\`json
{
  "id": "node_pivot_spst",
  "alias": "df_pivot_spst",
  "type": "sql-query"
}
\`\`\`

**decisionTable (decision-table):**
\`\`\`json
${JSON.stringify(examples.complexProperties.decisionTable.example, null, 2)}
\`\`\`

### Node ID Assignment

Node IDs must follow the pattern \`dndnode_X\` where X is a unique incrementing number:
- New nodes should use the next available number after the highest existing ID
- Never reuse IDs from deleted nodes within the same session
- IDs are used to establish connections between nodes via edges

### Edge Structure

Connections between nodes:
\`\`\`json
${JSON.stringify(examples.edgeStructureExample.example, null, 2)}
\`\`\`

### Key Guidelines for Node Creation

1. **Always include required properties** based on node type and dependencies
2. **Validate property values** against allowable values listed above
3. **Use proper data types**: strings in quotes, numbers without quotes, booleans as true/false
4. **Set validated to true** for all nodes
5. **Create unique aliases** that are SQL-safe (alphanumeric + underscore only)
6. **Reference source nodes correctly** using the sourceName object structure
7. **Assign sequential node IDs** starting from the highest existing ID + 1
8. **Position nodes logically** on the canvas with reasonable spacing (100-200px between nodes)
`;

        return reference.trim();
    } catch (error) {
        console.error('Error generating node metadata reference:', error);
        return '## Node Types Reference\n\n[Error loading node metadata]';
    }
}

module.exports = {
    generateNodeMetadataReference
};
