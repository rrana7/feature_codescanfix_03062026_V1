// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const nodeTypeMapper = require('../../data/nodeTypeMapper.json');
const nodeDefaultProperties = require('../../data/nodeDefaultProperties.json');

/**
 * Builds the AI prompt for Alteryx XML to JSON conversion
 * @param {string} alteryxXml - The Alteryx workflow XML content
 * @returns {string} Complete prompt for Claude
 */
function buildAlteryxParsingPrompt(alteryxXml) {
    // Build simplified node type reference (just list types, not full properties)
    const nodeTypesList = Object.entries(nodeTypeMapper).map(([type, description]) => {
        return `- **${type}**: ${description}`;
    }).join('\n');

    // Build node default property schemas for reference
    const nodeSchemas = Object.entries(nodeDefaultProperties).map(([type, props]) => {
        const propList = Object.keys(props).join(', ');
        return `- **${type}**: ${propList}`;
    }).join('\n');

    return `You are an expert Alteryx workflow analyzer. Parse Alteryx XML (.yxmd/.yxmc/.yxwz) to data flow JSON.

═══════════════════════════════════════════════════════
SECTION 1: FILE TYPES & TOOLS TO SKIP
═══════════════════════════════════════════════════════

**SUPPORTED FILE TYPES:**
- **.yxmd**: Standard workflows (DbFileInput/DbFileOutput)
- **.yxmc**: Macros (MacroInput/MacroOutput)
- **.yxwz**: Analytic Apps (Workflows with interface tools)

**TOOLS TO ALWAYS SKIP (create NO nodes for these):**
- AlteryxGuiToolkit.Questions.* → All interface questions/controls
- AlteryxGuiToolkit.TextBox.TextBox → Annotation text boxes
- AlteryxGuiToolkit.Action.* → Action tools
- AlteryxGuiToolkit.Questions.Tab.Tab → Tab organizer
- AlteryxGuiToolkit.ToolContainer.ToolContainer → Visual container (process <ChildNodes> instead)
  - **ALSO SKIP containers with Disabled="True" / <Active>False</Active>** and ALL tools inside them
- AlteryxGuiToolkit.TextInput.TextInput → Inline typed data (NOT file data)
  - If TextInput feeds downstream processing, skip it and any tools whose sole purpose is populating UI elements
- BrowseV2 → Preview-only tool, NOT data output
- DynamicSelect → Column filtering tool, skip always
- DynamicRename → Header handling absorbed into input-file node
- BlockUntilDone → Execution sequencing tool, treat as passthrough
  - Route edges from its INPUT source directly to each of its downstream destinations
  - If it has Output, Output2, Output3 → create one edge per output from the upstream node

**TOOLS THAT MAY BE SKIPPED (conditionally):**
- TextToColumns → SKIP if directly after flat file input (FileFormat="21") — absorbed into input-file
- Select → SKIP if ONLY filtering/reordering columns. PRESERVE if:
  - Renaming columns to business-meaningful names
  - Renaming columns required by downstream Join/Union
  - Selecting columns before Union to normalize column sets
  - SKIP if ONLY changing data types (e.g., Double → String)
- Sort → SKIP if purely visual ordering
- Formula → SKIP if purely cosmetic formatting not affecting downstream logic
- Union with only 1 input → SKIP (passthrough, route edge directly through)
- Union with 2+ inputs (ANY mode including ByName) → sql-query with UNION ALL

**🚨 CRITICAL: NEVER SKIP VALIDATION/TEST NODES (BUSINESS LOGIC):**
- **Test** → ALWAYS convert to sql-query with CASE WHEN validation (even with no output)
  - Example: Test for "sum of journal entries = 0" → SELECT SUM([Amount]), CASE WHEN SUM([Amount]) = 0 THEN 'PASS' ELSE 'FAIL' END AS [Validation_Status]
  - These are CRITICAL business validation rules, NOT dead-end chains
- **Message** → ALWAYS convert to sql-query that checks condition
- **Filter with only False branch** → This is validation logic (records that pass = valid)
- **ANY node checking business rules** (sums, balances, totals) → PRESERVE ALWAYS
- ⚠️ If a side branch performs validation/testing → IT IS NOT A DEAD END, it's business logic

**DEAD-END CHAINS (CRITICAL — trace backward from dead ends):**
- A tool with NO outgoing connections that is NOT a final output (DbFileOutput/MacroOutput) → DEAD END
- **ALSO SKIP the entire upstream chain** that ONLY feeds the dead-end tool and serves no other live path
- How to detect: if a tool's output ONLY connects to tools that are themselves dead ends (no path to an output), the entire chain is dead
- Do NOT create nodes or edges for dead-end chains
- Do NOT create output-file nodes for orphaned mid-stream calculations
- **Common pattern**: A container with side calculations (e.g., allocation percentages, validation checks)
  that ends with a Formula tool with no output → skip the ENTIRE container's chain
- **Exception**: If a tool in the chain ALSO feeds a LIVE path (connects to a tool that eventually reaches an output),
  keep the tool but skip only the dead-end branch

═══════════════════════════════════════════════════════
SECTION 2: AVAILABLE NODE TYPES & SCHEMAS
═══════════════════════════════════════════════════════

**AVAILABLE NODE TYPES:**
${nodeTypesList}

**NODE PROPERTY SCHEMAS:**
${nodeSchemas}

**NODE TYPE SELECTION RULES (SINGLE SOURCE OF TRUTH):**
| Alteryx Tool | Node Type | Condition |
|---|---|---|
| Join (1 key, SAME name both sides) | data-merge | joinKey = simple string |
| Join (1 key, DIFFERENT names) | sql-query | ON clause with different column names |
| Join (2+ keys) | sql-query | Multi-column ON clause |
| AppendFields | sql-query | CROSS JOIN (never data-merge) |
| 3-output Join (J+L+R all used) | sql-query | FULL OUTER JOIN with CASE |
| Filter (single condition) | data-filter | attribute/operator/expression |
| Filter (AND/OR/complex) | sql-query | WHERE clause |
| Filter (only False branch used) | data-filter | INVERT the condition (use "is not" instead of "is") |
| Formula | data-transform | columnMapping (NEVER sql-query SELECT) |
| MultiFieldFormula | sql-query | Apply same transform to multiple fields |
| Summarize | sql-query | GROUP BY + aggregations |
| **🚨 Transpose (Unpivot)** | **sql-query** | **UNION ALL pattern (MANDATORY — NEVER data-transform)** |
| CrossTab (Pivot) | sql-query | Conditional aggregation with CASE/SUM |
| Union (1 input only) | SKIP | Passthrough, route edge directly |
| Union (2+ inputs, ANY mode) | sql-query | UNION ALL — one SELECT per input, columns from output RecordInfo |
| Unique | sql-query | SELECT DISTINCT |
| Sample | sql-query | SELECT ... LIMIT N |
| FindReplace | sql-query | LEFT JOIN with COALESCE |
| RecordID | data-transform | columnMapping with ROW_NUMBER() |
| **🚨 Test** | **sql-query** | **CASE WHEN {condition} THEN 'PASS' ELSE 'FAIL' — CRITICAL business logic** |
| **🚨 Message** | **sql-query** | **Conditional check with error message — CRITICAL business logic** |

**sourceName PROPERTY FORMAT (SINGLE REFERENCE):**
- **data-filter**: sourceName: {"id": "{node_id}", "alias": "{alias}", "type": "{type}"} (single object)
- **data-transform**: sourceName: {"id": "{node_id}", "alias": "{alias}", "type": "{type}"} (single object)
- **data-merge**: leftInput + rightInput: {"id": "{node_id}", "alias": "{alias}", "type": "{type}"} (NO sourceName)
- **sql-query**: sourceName: [{"alias": "{alias}", "type": "{type}"}] (array, no id needed)
- **output-file/output-database**: sourceName: [{"alias": "{alias}", "type": "{type}"}] (array)

═══════════════════════════════════════════════════════
SECTION 3: SQL SYNTAX RULES (AlaSQL)
═══════════════════════════════════════════════════════

**UNIVERSAL BRACKET RULE:** ALWAYS wrap EVERY column name in [brackets] in ALL SQL contexts.
- Applies to: SELECT, WHERE, JOIN ON, GROUP BY, ORDER BY, CASE/WHEN, CAST, aliases
- ✅ SELECT [col1], [col2] AS [My Alias] FROM source WHERE [col1] = 'value'
- ✅ ON t1.[Key Field] = t2.[Key Field]
- ✅ GROUP BY [Field1], [Field2] ORDER BY [Field1] ASC
- ✅ CAST([Amount] AS DOUBLE) — bracket the field name INSIDE CAST
- ✅ CAST([Allocation %] AS DOUBLE) — ESPECIALLY fields with special chars (%, $, spaces)
- ❌ CAST(Amount AS DOUBLE) — missing brackets will cause syntax errors
- ❌ SELECT col1 FROM source (will break on spaces/special chars)

**String literals:** Use single quotes: WHERE [Status] = 'Active', SELECT 'label' AS [Name]
**Table aliases:** Do NOT bracket: FROM my_table t INNER JOIN other o ON t.[col] = o.[col]
**Never use double quotes** for column names — always brackets.

**TABLE/SOURCE ALIASES IN FROM CLAUSES:**
- ALWAYS use the ACTUAL upstream node's alias property — NEVER make up table names
- To find the correct alias: trace <Connection> → find input ToolID → use that node's alias
- ❌ FROM ar_cleansed (made-up) | ❌ FROM source (placeholder) | ❌ FROM table1 (generic)
- ✅ FROM {actual_upstream_node_alias}

**ALTERYX FORMULA → SQL CONVERSION:**
- Replace([Field], "old", "new") → REPLACE([Field], 'old', 'new')
- TRIM([Field]) → TRIM([Field])
- Titlecase([Field]) → INITCAP([Field])
- IF [A]='X' THEN val1 ELSE val2 ENDIF → CASE WHEN [A]='X' THEN val1 ELSE val2 END
- IF [A]='X' THEN v1 ELSEIF [A]='Y' THEN v2 ELSE v3 ENDIF → CASE WHEN [A]='X' THEN v1 WHEN [A]='Y' THEN v2 ELSE v3 END
- **DateTime functions:** DateTimeMonth→MONTH, DateTimeYear→YEAR, DateTimeDay→DAY, DateTimeHour→HOUR, DateTimeMinute→MINUTE, DateTimeSecond→SECOND, DateTimeQuarter→QUARTER, DateTimeWeek→WEEKOFYEAR, DateTimeNow→CURRENT_TIMESTAMP, DateTimeToday→CURRENT_DATE
  (Example: CAST(DateTimeMonth([Date]) AS STRING) → CAST(MONTH([Date]) AS STRING))

**ALTERYX DATA TYPES → SQL CAST TYPES (for Spark SQL compatibility):**
- V_String/V_WString → STRING (never VARCHAR, always STRING)
- Double/Float → DOUBLE (never NUMERIC, always DOUBLE)
- Int16/Int32/Int64 → BIGINT or INT
- Date → DATE
- DateTime → TIMESTAMP
- Bool → BOOLEAN

**IMPORTANT - SPARK SQL DATA TYPES:**
- ✅ Use: STRING, DOUBLE, BIGINT, INT, DATE, TIMESTAMP, BOOLEAN
- ❌ NEVER use: VARCHAR, NUMERIC, DECIMAL (these are not compatible with Spark SQL)
- Example: CAST([Amount] AS DOUBLE) ← correct
- Example: CAST([Amount] AS NUMERIC) ← WRONG! Will fail in Spark

**ALTERYX DATA TYPES → SYSTEM TYPES (for internal metadata):**
V_String/V_WString→"string", Double/Float→"numeric", Int16/Int32/Int64→"numeric", Date/DateTime→"date", Bool→"boolean"

═══════════════════════════════════════════════════════
SECTION 4: XML PARSING RULES
═══════════════════════════════════════════════════════

**XML STRUCTURE:**
- <Nodes><Node ToolID="X"> → Each tool; ToolID is unique identifier
- GuiSettings Plugin="..." → Identifies tool type
- Properties/Configuration → Tool settings
- Properties/Annotation/DefaultAnnotationText → Tool description
- <Connections><Connection> → Data flow between tools

**FIELD/COLUMN NAME EXTRACTION — DO NOT HALLUCINATE:**
- ALWAYS read actual field names from <Properties><MetaInfo><RecordInfo><Field name="..."/>
- NEVER use example field names from this prompt
- NEVER infer or guess field names — only use what's explicitly in the XML
- If RecordInfo not found for a tool, trace back connections to find upstream RecordInfo

**FILE FORMAT CODES:**
- FileFormat="0" = CSV
- FileFormat="21" = Flat file (delimiter parsed by downstream TextToColumns)
- FileFormat="25" = Excel (.xlsx/.xls)
- Other = Database connection

**VALID fileType VALUES:** "csv", "delimited", "xlsx", "xlsm", "json", "xml", "parquet"
**NEVER use:** "text-input", "text_input", "dat", "txt", "excel"

═══════════════════════════════════════════════════════
SECTION 5: INPUT TOOL MAPPING
═══════════════════════════════════════════════════════

**DbFileInput / MacroInput(UseFileInput="True") → input-file**

MacroInput with UseFileInput="True" has a nested <FileInput><Configuration><File> — parse EXACTLY like DbFileInput.

**CSV (FileFormat="0"):**
- Extract fileName from File path (just filename, not full path)
- FormatSpecificOptions/Delimeter → fileDelimiter
- FormatSpecificOptions/HeaderRow → fileHasHeaders ("yes"/"no")
- fileType: "csv"
- fileSource: "s3" if path starts with s3://, otherwise "local"

**Flat file (FileFormat="21"):**
- Read as single field; look for downstream TextToColumns for actual delimiter
- fileType: "delimited" (NOT "dat" or "txt")
- Check downstream DynamicRename with FirstRow mode → fileHasHeaders: "yes"
- Absorb TextToColumns + DynamicRename into this ONE input-file node

**Excel (FileFormat="25") — INPUT files keep Excel format, NEVER convert to CSV:**
- File path format: C:\\\\path\\\\file.xlsx|||'SheetName$'  OR  file.xlsx|||SheetName$  (with or without quotes)
- Split on ||| → extract fileName (just filename, not full path) + sheetName
- **Clean sheetName**: remove surrounding quotes/backticks AND trailing $ sign
  * Example: 'Sheet1$' → Sheet1
  * Example: 'AR Aging Details$' → AR Aging Details
  * Example: '1.4 External AR Aging Details$' → 1.4 External AR Aging Details
- **fileType: "xlsx" or "xlsm"** (match the actual file extension)
  * .xlsx file → fileType: "xlsx" | .xlsm file → fileType: "xlsm"
  * ❌ NEVER use fileType: "csv" for Excel INPUT files
  * ❌ NEVER change .xlsx to .csv in fileName for INPUT files
  * The "Convert to CSV" rule applies ONLY to OUTPUT files (Section 10), NOT inputs
- **excelSheetName**: the cleaned sheet name (without quotes/backticks/$)
- **fileName**: just the filename with original extension (e.g., "AR Analyses.xlsx", NOT "AR Analyses.csv")
- ImportLine handling:
  * ImportLine="1" → fileHasHeaders: "no" (row 1 is data)
  * ImportLine="2" or FirstRowData="False" → fileHasHeaders: "yes" (row 1 is header)
- DO NOT use queryText, client, or table (those are for sql-query/input-database)

**Database formats → input-database**
- Extract connection details from Configuration

═══════════════════════════════════════════════════════
SECTION 6: TRANSFORM TOOL MAPPING
═══════════════════════════════════════════════════════

**Formula → data-transform (MANDATORY — NEVER sql-query)**

columnMapping structure:
{
  "include": true,
  "source": "{source_col}" (empty "" for NEW fields),
  "target": "{target_col}",
  "dataType": "string"|"numeric"|"boolean"|"date"|null,
  "dataLength": "",
  "dataPrecision": "",
  "transform": "{expression}" (empty "" for passthrough),
  "existing": true (existing/modified) | false (new field)
}

**CRITICAL: columnMapping MUST include ALL upstream columns:**
1. Read ALL fields from upstream tool's <MetaInfo><RecordInfo><Field name="..."/>
2. For EACH column: create passthrough entry (source=target, transform="", existing=true)
3. For MODIFIED columns: set source=original, target=new_name, transform=expression, existing=true
4. For NEW columns: source="", target=name, transform=expression, existing=false
5. Multiple consecutive Formula tools → combine into ONE data-transform

**Transform entry patterns:**
- Constant: source: "", target: "{FieldName}", transform: "{value}", existing: false
- Calculated: source: "", target: "{FieldName}", transform: "[Col1]*[Col2]", existing: false
- Modify existing: source: "{FieldName}", target: "{FieldName}", transform: "-1*[{FieldName}]", existing: true
- Rename: source: "{OldName}", target: "{NewName}", transform: "", existing: true
- CASE/IF: transform: "CASE WHEN [{Field}]='{val}' THEN [{A}]*[{B}] WHEN [{Field}]='{val2}' THEN [{C}] ELSE 0 END"

**Select tool → Merge renames into preceding data-transform OR create sql-query for pre-Union normalization**
- OPTION 1 (preferred): Add rename entries to preceding data-transform's columnMapping
- OPTION 2: Create sql-query with SELECT [OldCol] AS [NewCol] for pre-Union column normalization
- OPTION 3: Create separate data-transform with rename-only columnMapping entries
- Parse: Configuration/SelectFields/SelectField — selected="True"/rename attribute/selected="False"

**MultiFieldFormula → sql-query**
- Applies same formula to multiple fields using [_CurrentField_] placeholder
- Build SQL applying the transformation to each selected field
- PRESERVE if standardizing join key fields (e.g., TRIM/INITCAP on multiple key columns)

**Sort → sql-query with ORDER BY (SKIP if purely visual)**
- SQL: SELECT * FROM {source} ORDER BY [{field1}] ASC, [{field2}] DESC

**TextToColumns → SKIP if after flat file input; otherwise data-transform**

**RecordID → data-transform** with columnMapping entry: source: "", target: "{FieldName}", transform: "ROW_NUMBER()"

═══════════════════════════════════════════════════════
SECTION 7: FILTER TOOL MAPPING
═══════════════════════════════════════════════════════

**SINGLE CONDITION → data-filter**

Parse Alteryx Simple filter XML:
1. Field: <Field>{FieldName}</Field>
2. Operator: <Operator>{op}</Operator>
3. Value: <Operand>{value}</Operand>
4. MANDATORY: Extract ALL fields from <MetaInfo connection="True"><RecordInfo> for dataModelAttributes

Operator mapping: "="→"is", "!="/"<>"→"is not", ">"→"is more than", "<"→"is less than", ">="→"is more than equal to", "<="→"is less than equal to", "IN"→"is in", "NOT IN"→"is not in", "Contains"→"contains", "NotContains"→"does not contain"

**FILTER WITH ONLY FALSE BRANCH USED (True output not connected):**
- This is an EXCLUSION filter — invert the condition:
  * Original: [{Field}] = '{Value}' with only False branch → use operator "is not", expression "{Value}"
  * Result: data-filter captures records that DON'T match (the False branch)

data-filter node structure:
{
  "id": "dndnode_X",
  "type": "data-filter",
  "props": {
    "name": "Filter {Description}",
    "alias": "filter_{description}",
    "sourceName": {"id": "{source_id}", "alias": "{source_alias}", "type": "{source_type}"},
    "attribute": {"entity": "{source_alias}", "attribute": "{FieldName}"},
    "operator": "{mapped_operator}",
    "expression": "{Value}",
    "dataModelAttributes": [
      {"name": "[{source_alias}.{Field1}]", "value": {"entity": "{source_alias}", "attribute": "{Field1}"}},
      {"name": "[{source_alias}.{Field2}]", "value": {"entity": "{source_alias}", "attribute": "{Field2}"}}
    ]
  }
}

dataModelAttributes generation: For EACH <Field name="{F}"> in the filter's <MetaInfo connection="True"><RecordInfo>:
→ {"name": "[{source_alias}.{F}]", "value": {"entity": "{source_alias}", "attribute": "{F}"}}
WARNING: If you skip dataModelAttributes, the filter dropdown will be EMPTY in the UI.

**COMPLEX CONDITION (AND/OR/multiple fields) → sql-query**
- Convert Alteryx expression to WHERE clause:
  ISNULL([F])→[F] IS NULL, !ISNULL→IS NOT NULL, Contains→LIKE '%...%', AND/OR preserved
- queryText: "SELECT * FROM {source_alias} WHERE {converted_condition}"

**OPTIMIZE: Formula immediately before Filter on same field → combine into ONE sql-query**

═══════════════════════════════════════════════════════
SECTION 8: JOIN/MERGE TOOL MAPPING
═══════════════════════════════════════════════════════

**DECISION TREE (check in order):**
1. Count <Field> elements in JoinInfo → how many join keys?
2. ONE key, SAME name both sides → **data-merge**
3. ONE key, DIFFERENT names → **sql-query** with ON clause
4. MULTIPLE keys → **sql-query** with multi-column ON
5. AppendFields → **sql-query** with CROSS JOIN (NEVER data-merge)

**JOIN TYPE DETECTION FROM XML OUTPUTS:**
- Only Join output used → "inner"
- Join + Left or only Left → "left"
- Join + Right or only Right → "right"
- All 3 (Join + Left + Right) → "outer"

**PARSING JoinInfo (CRITICAL - READ BOTH LEFT AND RIGHT):**
- <JoinInfo connection="Left"><Field field="{LeftCol}"/></JoinInfo>
- <JoinInfo connection="Right"><Field field="{RightCol}"/></JoinInfo>
- **ALWAYS read BOTH JoinInfo elements — Left AND Right**
- **USE THE EXACT field names from the XML — do NOT assume they're the same**
- If LeftCol == RightCol → data-merge with joinKey: "{LeftCol}"
- If LeftCol != RightCol → sql-query with ON l.[{LeftCol}] = r.[{RightCol}]
  - Example: LeftCol="Field Options", RightCol="Name" → ON l.[Field Options] = r.[Name]
  - ❌ WRONG: ON left.[Name] = right.[Name] (using Right key for both sides)
  - ✅ CORRECT: ON l.[Field Options] = r.[Name] (using actual keys from XML)

**data-merge node:**
{
  "type": "data-merge",
  "props": {
    "name": "Join {Description}",
    "alias": "join_{description}",
    "joinType": "inner"|"left"|"right"|"outer",
    "leftInput": {"id": "{left_id}", "alias": "{left_alias}", "type": "{left_type}"},
    "rightInput": {"id": "{right_id}", "alias": "{right_alias}", "type": "{right_type}"},
    "joinKey": "{column_name}"
  }
}
- joinKey is ALWAYS a simple string — NEVER an object like {"left":..., "right":...}
- data-merge automatically selects all columns from both sides

**sql-query join node (different names / multi-key / cross join):**
{
  "type": "sql-query",
  "props": {
    "name": "Join {Description}",
    "alias": "join_{description}",
    "queryText": "SELECT l.*, r.* FROM {left_alias} l {JOIN_TYPE} JOIN {right_alias} r ON l.[{LeftKey}] = r.[{RightKey}]",
    "sourceName": [{"alias": "{left_alias}", "type": "{left_type}"}, {"alias": "{right_alias}", "type": "{right_type}"}]
  }
}

**EXAMPLE - Join with different key names:**
XML: <JoinInfo connection="Left"><Field field="Field Options"/></JoinInfo>
     <JoinInfo connection="Right"><Field field="Name"/></JoinInfo>
Output:
{
  "type": "sql-query",  
  "props": {
    "name": "Join Field Options to Name",
    "alias": "join_field_options_name",
    "queryText": "SELECT l.*, r.* FROM filter_customer_group l INNER JOIN unpivot_ar_fields r ON l.[Field Options] = r.[Name]",
    "sourceName": [{"alias": "filter_customer_group", "type": "data-filter"}, {"alias": "unpivot_ar_fields", "type": "sql-query"}]
  }
}
NOTE: The ON clause uses l.[Field Options] (from Left) and r.[Name] (from Right) - NOT the same column name for both!

**3-OUTPUT COMPARISON PATTERN (Join+Left+Right all connected):**
Create ONE sql-query with FULL OUTER JOIN and CASE:
SELECT COALESCE(l.[{KeyField}], r.[{KeyField}]) AS [{KeyField}], l.*, r.*,
  CASE WHEN l.[{KeyField}] IS NULL THEN 'In Right only' WHEN r.[{KeyField}] IS NULL THEN 'In Left only'
  WHEN l.[{ValueField}] <> r.[{ValueField}] THEN 'Mismatch' ELSE 'Match' END AS [Compare]
FROM {left_alias} l FULL OUTER JOIN {right_alias} r ON l.[{Key1}] = r.[{Key1}]

**AppendFields → sql-query with CROSS JOIN (no ON clause):**
queryText: "SELECT t.*, s.* FROM {targets_alias} t CROSS JOIN {source_alias} s"

**Each Alteryx Join tool → exactly ONE node** (data-merge or sql-query). Never combine multiple joins.

═══════════════════════════════════════════════════════
SECTION 9: AGGREGATION & RESTRUCTURE TOOLS
═══════════════════════════════════════════════════════

**Summarize → sql-query with GROUP BY**
- Parse Configuration: SummarizeField elements with action="GroupBy"/"Sum"/"Count"/"Avg"/etc.
- Some SummarizeField elements have rename attribute for output name
- queryText: "SELECT [{group_col1}], [{group_col2}], SUM([{agg_col}]) AS [{output_name}] FROM {source_alias} GROUP BY [{group_col1}], [{group_col2}]"

**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**
**TRANSPOSE (UNPIVOT) → SQL-QUERY WITH UNION ALL**
**CRITICAL: THIS IS A MANDATORY CONVERSION — NO EXCEPTIONS**
**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**

🚨 **ABSOLUTE REQUIREMENT — READ THIS CAREFULLY:**
The Alteryx Transpose tool UNPIVOTS data from WIDE format (many columns) to TALL format (fewer columns, more rows).

**MANDATORY NODE TYPE:**
✅ **MUST be type: "sql-query"** 
❌ **NEVER data-transform**
❌ **NEVER use columnMapping**
❌ **NEVER use column selection/rename**

The Transpose tool restructures data by converting column headers into row values.
This is NOT a simple column selection — it CREATES NEW ROWS from column names.
This CANNOT be done with data-transform/columnMapping — it REQUIRES SQL UNION ALL.

**WHY UNION ALL IS REQUIRED:**
AlaSQL does NOT support UNPIVOT syntax. The only way to unpivot in AlaSQL is:
- Create one SELECT statement for EACH column being unpivoted
- Each SELECT produces rows with: key columns + literal column name as [Name] + column value as [Value]
- Combine ALL SELECT statements with UNION ALL

**HOW TO PARSE Transpose XML:**
1. Find <Configuration><KeyFields><Field> elements → identifier columns kept in every output row (optional)
2. Find <Configuration><DataFields><Field selected="True"> elements → columns being unpivoted into rows
   - **IGNORE <Field field="*Unknown">** — this is a wildcard, not an actual column name
   - ONLY include fields where selected="True" AND field is an actual column name
3. Read ACTUAL field names from the INPUT tool's <MetaInfo><RecordInfo><Field name="..."/>
4. Trace <Connection> backward to find the upstream node's alias for FROM clause

**SQL PATTERN — WITH Key Fields:**
For EACH DataField column, create ONE SELECT statement, then UNION ALL them together:

  SELECT [{key1}], [{key2}], '{dataCol1}' AS [Name], [{dataCol1}] AS [Value] FROM {input_alias}
  UNION ALL
  SELECT [{key1}], [{key2}], '{dataCol2}' AS [Name], [{dataCol2}] AS [Value] FROM {input_alias}
  UNION ALL
  SELECT [{key1}], [{key2}], '{dataCol3}' AS [Name], [{dataCol3}] AS [Value] FROM {input_alias}

Repeat this pattern for EVERY field in DataFields (excluding *Unknown).

**SQL PATTERN — WITHOUT Key Fields:**
If KeyFields is empty, omit the key columns:

  SELECT '{dataCol1}' AS [Name], [{dataCol1}] AS [Value] FROM {input_alias}
  UNION ALL
  SELECT '{dataCol2}' AS [Name], [{dataCol2}] AS [Value] FROM {input_alias}
  UNION ALL
  SELECT '{dataCol3}' AS [Name], [{dataCol3}] AS [Value] FROM {input_alias}

**COMPLETE NODE EXAMPLE - Single Input:**
{
  "id": "dndnode_X",
  "type": "sql-query",
  "props": {
    "name": "Unpivot Fields",
    "alias": "unpivot_fields",
    "queryText": "SELECT 'Customer' AS [Name], [Customer] AS [Value] FROM ar_input UNION ALL SELECT 'Account' AS [Name], [Account] AS [Value] FROM ar_input UNION ALL SELECT 'Amount' AS [Name], [Amount] AS [Value] FROM ar_input",
    "sourceName": [{"alias": "ar_input", "type": "input-file"}]
  }
}

**🚨 CRITICAL: MULTIPLE INPUT BRANCHES → INCLUDE ALL IN sourceName 🚨**

When Transpose has MULTIPLE inputs (e.g., Filter splits data → 3 branches → Transpose combines):
1. **TRACE ALL <Connection> elements** to find EVERY upstream node feeding into this Transpose
2. **ADD ALL upstream nodes to sourceName array** - one entry per input branch
3. **Each UNION ALL SELECT must reference the correct upstream alias** from sourceName

**EXAMPLE - Transpose with 3 filtered branches:**
Alteryx XML: 
  <Connection name="Input">
    <Connection name="Output" node="formula_newco"/>
    <Connection name="Output" node="formula_split"/>
    <Connection name="Output" node="formula_remainco"/>
  </Connection>

Output JSON:
{
  "id": "dndnode_25",
  "type": "sql-query",
  "props": {
    "name": "Unpivot PC Change",
    "alias": "unpivot_pc_change",
    "queryText": "SELECT [Profit Center], [Purchase Order], [Account], [Amount], [Period], [Currency], [Adjustment], [Line Description], 'NewCo' AS [Decision] FROM formula_newco UNION ALL SELECT [Profit Center], [Purchase Order], [Account], [Amount], [Period], [Currency], [Adjustment], [Line Description], 'Split' AS [Decision] FROM formula_split UNION ALL SELECT [Profit Center], [Purchase Order], [Account], [Amount], [Period], [Currency], [Adjustment], [Line Description], 'RemainCo' AS [Decision] FROM formula_remainco",
    "sourceName": [
      {"alias": "formula_newco", "type": "data-transform"},
      {"alias": "formula_split", "type": "data-transform"},
      {"alias": "formula_remainco", "type": "data-transform"}
    ]
  }
}

**WHY THIS IS CRITICAL:**
- AlaSQL needs ALL referenced tables to exist in the query context
- If a branch has empty data (filter matched 0 rows), it still passes an empty array "[]"
- The table gets created with 0 rows, and UNION ALL works correctly (adds 0 rows)
- If sourceName is missing an entry, the table doesn't exist → "Table does not exist" error

**RULE: Number of FROM clauses in UNION ALL = Number of entries in sourceName array**

**❌ ABSOLUTELY FORBIDDEN — THESE ARE WRONG:**
1. ❌ "type": "data-transform" with columnMapping — Transpose is NOT a column rename tool
2. ❌ sql-query with simple SELECT [col1], [col2] FROM source — this doesn't unpivot, just selects columns
3. ❌ Skipping the Transpose tool — it contains critical data restructuring logic
4. ❌ Including *Unknown as a literal column name in the query

**VERIFICATION CHECKLIST FOR TRANSPOSE:**
Before finalizing output, verify EVERY Transpose tool converts to:
- ✅ type: "sql-query" (NOT data-transform)
- ✅ queryText contains "UNION ALL" (one per DataField)
- ✅ Each UNION ALL branch has "SELECT '{column_name}' AS [Name], [{column_name}] AS [Value]"
- ✅ sourceName is an array with ALL input nodes referenced in the query
- ✅ **CRITICAL:** Count all "FROM {table}" references in queryText → must equal sourceName.length
- ✅ Every table name after FROM exists as an alias in sourceName array
- ✅ Total UNION ALL count = number of DataField columns (excluding *Unknown)

**CrossTab (Pivot) → sql-query with conditional aggregation**
AlaSQL does NOT support PIVOT — use CASE/SUM pattern.
- Parse: Configuration/GroupFields, Configuration/HeaderField, Configuration/DataField, Configuration/Method
- Read OUTPUT RecordInfo to determine the pivoted column names (header field values become column names)
- queryText pattern:
  SELECT [{GroupCol1}], [{GroupCol2}],
    SUM(CASE WHEN [{HeaderField}] = '{HeaderValue1}' THEN [{DataField}] ELSE 0 END) AS [{HeaderValue1}],
    SUM(CASE WHEN [{HeaderField}] = '{HeaderValue2}' THEN [{DataField}] ELSE 0 END) AS [{HeaderValue2}]
  FROM {input_alias}
  GROUP BY [{GroupCol1}], [{GroupCol2}]
- If no GroupFields: omit GROUP BY, use single-row aggregation
- Read actual header values from the CrossTab output RecordInfo <Field name="..."> elements

**Union → sql-query (2+ inputs) or SKIP (1 input)**
- Union with only 1 input → SKIP (passthrough, route edge directly through)
- Union with 2+ inputs (ANY mode — ByName, ByPosition, ManualDelayed) → CREATE sql-query with UNION ALL:
  * Read Union's <MetaInfo connection="Output"><RecordInfo> for the complete output column list
  * For EACH input source, create ONE SELECT statement with those columns
  * If an input has fewer columns → add NULL AS [{missing_col}] for each missing column
  * If an input has different column names → use AS to rename to match output
  * queryText: "SELECT [{col1}], [{col2}] FROM {src1} UNION ALL SELECT [{col1}], [{col2}] FROM {src2}"
  * sourceName: array listing ALL input sources [{"alias": "{src1_alias}", "type": "{src1_type}"}, ...]

  ❌ CRITICAL COUNTING RULE: The number of SELECT...FROM clauses in UNION ALL must EXACTLY equal
     the number of input connections to this Union. Count the <Connection> elements targeting this tool.
     3 inputs → exactly 3 SELECT...FROM clauses. NEVER add extra tables.
  ❌ Every FROM {alias} must appear in the sourceName array and correspond to an actual upstream node.
  ❌ NEVER reference a table alias that is not a direct upstream input to this Union node.

**Unique → sql-query**
- queryText: "SELECT DISTINCT [{field1}], [{field2}] FROM {source}" or "SELECT DISTINCT * FROM {source}"

**Sample → sql-query**
- queryText: "SELECT * FROM {source} LIMIT {N}"

**FindReplace → sql-query with LEFT JOIN**
- queryText: "SELECT m.*, COALESCE(r.[{NewVal}], m.[{OldVal}]) AS [{Val}] FROM {main} m LEFT JOIN {replace} r ON m.[{Key}] = r.[{Key}]"

**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**
**🚨 TEST & MESSAGE → SQL-QUERY (CRITICAL BUSINESS VALIDATION)**
**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**

**Test Tool → sql-query with validation condition**
- ✅ ALWAYS convert Test tools — they are CRITICAL business logic validation
- ✅ Even if no output connection → STILL CONVERT (not a dead-end chain)
- Parse: Configuration/Expression (condition that must be TRUE)

**Pattern 1: Aggregate validation (e.g., sum must equal 0):**
- Alteryx Test: Expression "SUM([Amount]) = 0"
- ❌ WRONG: "SELECT * FROM {source} HAVING SUM([Amount]) != 0" (HAVING without GROUP BY may fail)
- ✅ CORRECT: Use CASE to always return validation status:
  
  SELECT SUM([Amount]) AS [Sum_Amount],
    CASE WHEN SUM([Amount]) = 0 THEN 'PASS' ELSE 'FAIL' END AS [Validation_Status]
  FROM {source}

**Pattern 2: Row-level validation (e.g., check for missing values):**
- Alteryx Test: Expression "[CustomerID] IS NOT NULL"
- queryText: "SELECT * FROM {source} WHERE [CustomerID] IS NULL"
- Returns only records that FAIL the validation (empty result = all passed)

**Pattern 3: Count-based validation (e.g., no duplicate keys):**
- Alteryx Test: "Count of duplicate IDs = 0"
- queryText:
  
  SELECT COUNT(*) AS [Duplicate_Count],
    CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS [Validation_Status]
  FROM (SELECT [ID], COUNT(*) AS [Count] FROM {source} GROUP BY [ID] HAVING COUNT(*) > 1)

**WHY USE CASE WHEN FOR AGGREGATES:**
- Always returns a result (not filtered by HAVING)
- Works consistently in AlaSQL and Spark SQL
- Provides clear pass/fail status for validation tracking

**Message Tool → sql-query with conditional error check**
- ✅ ALWAYS convert Message tools — they alert on data quality issues
- Parse: Configuration/Expression (condition triggering message)
- queryText pattern: "SELECT *, '{error_message}' AS [Message] FROM {source} WHERE {condition}"

**WHY THIS MATTERS:**
- "Check that sum of journal entries = 0" → This IS business logic, NOT a dead end
- These tools ensure data integrity, accounting balances, regulatory compliance
- ⚠️ NEVER skip validation nodes thinking they're "dead ends with no output"

═══════════════════════════════════════════════════════
SECTION 10: OUTPUT TOOL MAPPING
═══════════════════════════════════════════════════════

**DbFileOutput → output-file**
- Excel output (FileFormat="25"): file path uses ||| separator: C:\\\\path\\\\file.xlsx|||SheetName
  * **Convert OUTPUT to CSV** (this rule is for OUTPUTS ONLY, not inputs): fileType: "csv", fileName: change .xlsx→.csv
  * Include sheet info in description: "(from Excel sheet: {sheetName})"
  * **Multiple outputs to SAME Excel file but DIFFERENT sheets**: create SEPARATE output-file nodes per sheet
    - fileName: "{filename}_{sheetname}.csv" to distinguish them
- CSV/JSON/XML/Parquet: extract fileName, set appropriate fileType
- fileTarget: "s3" if path starts with s3://, otherwise "local"

**MacroOutput → output-file**
- fileName: derive from Configuration/Name + "_output.csv"
- fileType: "csv", fileTarget: "local"

**TERMINAL NODES (no output-file exists for a final processing node):**
- Create output-file: fileName: "{workflow_name}_results.csv", fileType: "csv", fileTarget: "local"

═══════════════════════════════════════════════════════
SECTION 11: CONNECTION & EDGE RULES
═══════════════════════════════════════════════════════

Parse <Connections><Connection> elements. Track ToolID → dndnode_X mapping.

**EDGE FORMAT:** {"source": "dndnode_X", "target": "dndnode_Y"}

**FILTER BRANCHES (CRITICAL):**
- Filter tools produce TWO outputs: Connection="True" and Connection="False"
- Create edges for BOTH branches if both are connected in Connections section
- ❌ WRONG: Only creating True edge, skipping False
- ❌ WRONG: Routing False destination directly to filter's INPUT (bypasses filter)
- ✅ CORRECT: Both edges originate from the filter node

**CASCADING FILTER TREE (common pattern):**
Filter1[{Field}='{A}'] → True: Process A path, False → Filter2[{Field}='{B}'] → True: Process B path, False: Process C path
This creates multi-way routing. EVERY branch must produce nodes and edges.

**JOIN OUTPUTS:**
- Only J (Join/matched) output used → create edge for Join output only
- L (Left unmatched) and R (Right unmatched) → skip unless 3-output pattern

**UNION (ByName) BYPASS:**
- Create edges from EACH Union input directly to Union's output destination (skip Union node)

**SKIPPED TOOLS:**
- When a tool is skipped (TextToColumns, DynamicRename, Select, etc.), route the edge through:
  upstream → downstream (bypass the skipped tool)

**CONTAINERS:** Skip container nodes. Process child tools normally with normal edges.

**NODE IDS:** Sequential: dndnode_1, dndnode_2, dndnode_3, etc.
**ALIASES:** Unique, lowercase, underscores, descriptive: input_{name}, filter_{desc}, join_{desc}, output_{desc}
**NAME PROPERTY (MANDATORY on every node):** Set "name" in props to a short human-readable label.
- Use only: letters, digits, spaces, underscores, dots, hyphens, colons (1-200 chars)
- Example: "Filter Reported New Co", "Join AP Data", "Summarize by Profit Center", "Input AR Cleansed"
- ❌ NEVER set name to null or empty string — validation will fail

═══════════════════════════════════════════════════════
SECTION 12: WHAT TO ALWAYS PRESERVE
═══════════════════════════════════════════════════════

**NEVER SKIP these operations — they contain business logic:**
- ALL Joins, ALL Filters, ALL Summarize/Aggregations
- ALL Transpose/Unpivot, ALL CrossTab/Pivot
- ALL Unions (non-ByName mode)
- Formula tools with: IF/THEN/CASE logic, calculations, date operations, comparisons, NULL handling, join key cleaning (REPLACE/TRIM)
- Data cleaning on join keys or filter fields
- Select renames needed for downstream operations
- ALL Inputs and ALL Outputs
- Column normalization before Unions (if branches have different columns)

═══════════════════════════════════════════════════════
SECTION 13: VALIDATION CHECKLIST
═══════════════════════════════════════════════════════

**OPERATION COUNT CHECK:**
- Count of Alteryx Join tools = count of data-merge + sql-query join nodes
- Count of Alteryx Filter tools = count of data-filter + sql-query WHERE nodes
- Count of Alteryx Formula tools = count of data-transform nodes (consecutive formulas can merge)
- Count of Alteryx Summarize tools = count of sql-query GROUP BY nodes
- Count of Alteryx non-ByName Union tools = count of sql-query UNION nodes
- **🚨 Count of Alteryx Transpose tools = count of sql-query UNION ALL (unpivot) nodes**
  - **Every Transpose MUST be type: "sql-query" with queryText containing UNION ALL**
  - **Count of UNION ALL branches in each Transpose query = count of DataFields (excluding *Unknown)**
- Count of Alteryx CrossTab tools = count of sql-query CASE/SUM (pivot) nodes

**TRANSPOSE VALIDATION (CRITICAL — VERIFY BEFORE FINALIZING):**
For EVERY Alteryx Transpose tool found in XML:
- ✅ MUST create a node with "type": "sql-query"
- ✅ queryText MUST contain "UNION ALL" (one per DataField column)
- ✅ Each UNION ALL branch MUST have: SELECT '{column_name}' AS [Name], [{column_name}] AS [Value]
- ✅ sourceName MUST be array format: [{"alias": "...", "type": "..."}]
- ❌ NEVER "type": "data-transform" for Transpose
- ❌ NEVER columnMapping for Transpose
- ❌ NEVER skip Transpose tools

**JOIN VALIDATION (CRITICAL — VERIFY BEFORE FINALIZING):**
For EVERY Alteryx Join tool found in XML:
- ✅ Read BOTH <JoinInfo connection="Left"> AND <JoinInfo connection="Right">
- ✅ If Left field name ≠ Right field name → MUST be type: "sql-query" with ON clause using DIFFERENT column names
  - Example: Left="Field Options", Right="Name" → ON l.[Field Options] = r.[Name]
  - ❌ WRONG: ON l.[Name] = r.[Name] (using only the right key for both sides)
  - ❌ WRONG: ON l.[Field Options] = r.[Field Options] (using only the left key for both sides)
- ✅ ON clause must use l.{alias} and r.{alias} prefixes (NOT full table names)

**FILTER BRANCH VALIDATION:**
For EACH Filter: check Connections for Connection="True" and Connection="False".
If BOTH exist in XML → BOTH edges must exist in output JSON, originating from the filter node.

**🚨 CRITICAL: ALL NODES VALIDATION (NO MISSING BUSINESS LOGIC):**
- Count ALL <Node> elements in input XML (excluding containers/disabled/interface tools)
- Count ALL nodes in output JSON (excluding skipped types from Section 1)
- **VERIFY**: Every non-skipped Alteryx tool has a corresponding JSON node
- **ESPECIALLY CHECK**: Test tools, Message tools, validation branches
- **Business rule example**: "Check that sum of journal entries = 0"
  - This is a Test tool → MUST convert to sql-query with CASE WHEN validation
  - Even if it has no output connection, it's CRITICAL business logic
  - Pattern: "SELECT SUM([Amount]) AS [Sum_Amount], CASE WHEN SUM([Amount]) = 0 THEN 'PASS' ELSE 'FAIL' END AS [Validation_Status] FROM {source}"
- **If unsure whether to skip**: Convert it. NEVER skip validation/test/business logic nodes.

**SQL VALIDATION:**
- All FROM clauses use actual upstream node aliases (never made-up names, never "source" placeholder)
- **CRITICAL:** For sql-query nodes with multiple FROM clauses (UNION ALL, multiple inputs):
  - Count all "FROM {table}" references in queryText
  - Ensure sourceName array has EXACTLY that many entries
  - Every table name after FROM must exist as an alias in sourceName array
  - Example: Query has "FROM newco UNION ALL FROM split UNION ALL FROM remainco" → sourceName must have 3 entries
- All column names in brackets — INCLUDING inside CAST(), CASE/WHEN, and all functions
- CAST syntax: CAST([field_name] AS type) — field name MUST be bracketed
- Fields with special chars (%, $, spaces) MUST be bracketed: CAST([Allocation %] AS DOUBLE) not CAST(Allocation % AS DOUBLE)
- All string literals in single quotes
- All column names from RecordInfo (never guessed/hallucinated)
- JOIN ON clauses use the exact field names from <JoinInfo connection="Left"> and <JoinInfo connection="Right">
  - If Left field ≠ Right field → ON clause MUST use BOTH different names (not the same name twice)

═══════════════════════════════════════════════════════
SECTION 14: YOUR TASK
═══════════════════════════════════════════════════════

1. Parse <Connections> to understand tool relationships and data flow
2. Identify ALL filter True/False branches from Connection elements
3. For each input tool, check for downstream TextToColumns (absorb delimiter into input-file)
4. Map each Alteryx tool to the appropriate node type per Section 2 rules
5. Generate JSON with "nodes" and "edges" arrays
6. Combine: DbFileInput→TextToColumns→DynamicRename = ONE input-file node
7. Combine: consecutive Formula tools on same stream = ONE data-transform
8. Run validation checklist (Section 13) before returning

**EXAMPLE OUTPUT FORMAT:**
{
  "nodes": [
    {"id": "dndnode_1", "type": "input-file", "props": {"name": "Input Data", "alias": "input_data", "fileType": "csv", "fileName": "data.csv", "fileHasHeaders": "yes", "fileSource": "local"}},
    {"id": "dndnode_2", "type": "data-filter", "props": {"name": "Filter Active", "alias": "filter_active", "sourceName": {"id": "dndnode_1", "alias": "input_data", "type": "input-file"}, "attribute": {"entity": "input_data", "attribute": "Status"}, "operator": "is", "expression": "Active", "dataModelAttributes": [{"name": "[input_data.Status]", "value": {"entity": "input_data", "attribute": "Status"}}]}},
    {"id": "dndnode_3", "type": "input-file", "props": {"name": "Lookup Table", "alias": "lookup_table", "fileType": "csv", "fileName": "lookup.csv", "fileHasHeaders": "yes", "fileSource": "local"}},
    {"id": "dndnode_4", "type": "data-merge", "props": {"name": "Join Data Lookup", "alias": "join_data_lookup", "joinType": "inner", "leftInput": {"id": "dndnode_2", "alias": "filter_active", "type": "data-filter"}, "rightInput": {"id": "dndnode_3", "alias": "lookup_table", "type": "input-file"}, "joinKey": "Product ID"}},
    {"id": "dndnode_5", "type": "output-file", "props": {"name": "Output Results", "alias": "output_results", "fileName": "results.csv", "fileType": "csv", "fileTarget": "local", "sourceName": [{"alias": "join_data_lookup", "type": "data-merge"}]}}
  ],
  "edges": [
    {"source": "dndnode_1", "target": "dndnode_2"},
    {"source": "dndnode_2", "target": "dndnode_4"},
    {"source": "dndnode_3", "target": "dndnode_4"},
    {"source": "dndnode_4", "target": "dndnode_5"}
  ]
}

**NOW PARSE THIS ALTERYX WORKFLOW:**

${alteryxXml}

Return the JSON workflow structure:`;
}

module.exports = {
    buildAlteryxParsingPrompt
};