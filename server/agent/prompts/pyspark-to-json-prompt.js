// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const nodeTypeMapper = require('../../data/nodeTypeMapper.json');
const nodeDefaultProperties = require('../../data/nodeDefaultProperties.json');

/**
 * Builds the AI prompt with context about available node types and expected output format
 * @param {string} pysparkCode - The PySpark code to parse
 * @returns {string} Complete prompt for Claude
 */
function buildPySparkParsingPrompt(pysparkCode) {
    // Build node type reference
    const nodeTypeReference = Object.entries(nodeTypeMapper).map(([type, description]) => {
        const props = nodeDefaultProperties[type];
        return `**${type}** (${description}):
  Properties: ${JSON.stringify(props, null, 2)}`;
    }).join('\n\n');

    return `You are an expert PySpark code analyzer. Your task is to parse PySpark code and convert it into a data flow graph structure.

**AVAILABLE NODE TYPES:**

${nodeTypeReference}

**YOUR TASK:**
1. Analyze the provided PySpark code
2. Identify data flow operations (reads, transforms, filters, joins, writes)
3. Map each operation to the appropriate node type from the list above
4. Generate a JSON structure with nodes and edges representing the data flow
5. **SKIP EMPTY TRANSFORM NODES:** If a data-transform node would have empty columnMapping (no actual transformation), skip it and connect downstream nodes directly to the source

**CRITICAL NODE CREATION RULES:**
- **DO NOT create data-transform nodes with empty columnMapping arrays**
- Only create transform nodes when there's actual transformation (.select(), .withColumnRenamed(), .withColumn(), .drop() with specific columns)
- If operation is just variable assignment without transformation, skip the node
- Example to SKIP: \`df2 = df1\` → Don't create transform node
- Example to SKIP: \`df2 = df1.drop("CurrencyLayerDimensionId")\` without .select() → If you can't populate columnMapping, skip the node
- Example to CREATE: \`df2 = df1.select("col1", "col2")\` → Create transform node with columnMapping

**COMMENT EXTRACTION:**
- If a single-line comment (# comment text) appears IMMEDIATELY before an operation, extract it as the node's description
- Example: If code has "# personal data" on the line before "input_personal = spark.read.format...", then set description: "personal data"
- Multi-line comments or explanatory notes (like "# Read Excel file") are NOT descriptions
- Only extract comments that describe the node's purpose/business context
- METADATA COMMENTS: Extract these specific comment patterns and map to properties:
  * "# Data Backbone: value" → dataBackbone: "value"
  * "# Client: value" → client: "value"
  * "# Connection: value" → connection: "value"
  * "# Database: value" → database: "value"
  * "# Table: value" → table: "value" (for input-database) or targetTable: "value" (for output-database)
  * "# Credentials: value" → credentials: "value"
- These metadata comments appear in groups before input-database and output-database operations

**IMPORTANT MAPPING RULES:**

- \`spark.sql("SELECT...")\` (without createOrReplaceTempView) → **input-database** node
  - Extract alias from variable name (e.g., \`df_csldn_chars = ...\`)
  - Store the full SQL query in queryText property
  - Extract metadata from comments above: dataBackbone, client, connection, database, table, credentials
  - Set client to "fabric-lakehouse" if code contains "# COMPATIBLE:" comments (Fabric notebook conversion), otherwise "glue" if not specified in comments
  - For fabric-lakehouse client: Set endpoint from AZURE_FABRIC_ENDPOINT env variable, set database from AZURE_FABRIC_LAKEHOUSE_NAME env variable
  - Extract description from comment immediately above metadata comments if present
  - Example comments: "# Extract LN_CSLDN_CHRSC_SPST", "# Data Backbone: name=...", "# Client: glue", "# Connection: sqlite_conn", "# Database: \${...}", "# Table: \${...}", "# Credentials: cred_name"
  - Creates input-database node with all metadata fields populated

- \`spark.table("table_name")\` → **input-database** node
  - Extract alias from variable name (e.g., \`account_dim = spark.table("AccountDimensions")\`)
  - Extract table name from the argument (e.g., "AccountDimensions")
  - Set table property to the extracted table name
  - Set client to "fabric-lakehouse" if code contains "# COMPATIBLE:" comments (Fabric notebook conversion), otherwise "glue" if not specified in comments
  - For fabric-lakehouse client: Set endpoint from AZURE_FABRIC_ENDPOINT env variable, set database from AZURE_FABRIC_LAKEHOUSE_NAME env variable
  - Extract metadata from comments above: dataBackbone, client, connection, database, credentials
  - Extract description from comment immediately above if present
  - Creates input-database node with table property populated

- \`spark.read.format(...).load(...)\` → **input-file** node
  - Extract alias from variable name (e.g., \`input_personal = ...\`)
  - Parse the .load() path to extract components:
    - If path is "s3://bucket-name/path/to/file.csv" → set s3BucketName: "bucket-name", s3FilePath: "path/to/file.csv", fileName: "file.csv"
    - If path contains variables like "s3://\${bucket}/\${path}/file.csv" → extract them as-is: s3BucketName: "\${bucket}", s3FilePath: "\${path}/file.csv"
    - Otherwise extract bucket and path normally
  - Set fileType based on .format() (csv, parquet, etc.)
  - Set fileSource to "s3" if path starts with s3://, otherwise "local"
  
- \`.select(...).cast(...)\` operations → **data-transform** node
  - Extract alias from variable name (e.g., \`trans_personal = ...\`)
  - Parse columnMapping from select/cast operations
  - **SKIP NODE IF EMPTY:** If columnMapping would be empty (no .select(), no .withColumnRenamed(), no .withColumn()), skip creating this node entirely
    * Instead, use the source node directly in downstream operations
    * Example: \`df2 = df1.drop("col")\` with no select → skip transform node, use df1 directly
    * Only create data-transform nodes when there's actual column transformation/selection
  - CRITICAL: Parse each col("source").alias("target").cast(Type()) pattern carefully
  - Example: \`col("customer_id").alias("customer_id").cast(StringType())\` becomes:
    {
      "include": true,
      "source": "customer_id",
      "target": "customer_id", 
      "dataType": "string",
      "dataLength": "",
      "dataPrecision": "",
      "transform": "",
      "existing": true
    }
  - Map PySpark types: StringType() → "string", IntegerType() → "numeric", DecimalType() → "numeric", DateType() → "date", BooleanType() → "boolean"
  - If no .cast() is present, default to "string"
  - sourceName must be an object: {"id": "source_node_id", "alias": "source_alias", "type": "source_node_type"}
  - You must extract ALL columns from the .select() statement
  - **HANDLE .withColumnRenamed() chained after .select():**
    * Example: \`.select('AccountNumber', 'AccountTypeId').withColumnRenamed("AccountNumber", "AccountDimensionId")\`
    * Apply the rename to the target column in columnMapping
    * Result: {"source": "AccountNumber", "target": "AccountDimensionId"}, {"source": "AccountTypeId", "target": "AccountTypeId"}
    * The renamed column name is what downstream operations will use (e.g., in joins)
    * Can have multiple .withColumnRenamed() calls - apply each in sequence
    * Example: \`.select('A', 'B').withColumnRenamed("A", "X").withColumnRenamed("B", "Y")\` → targets become "X" and "Y"
  - **HANDLE .withColumn() chained after .select():**
    * Example: \`.select('Name', 'Date').withColumn("PeriodDimensionId", F.date_format(F.col("Date"), "yyyyMMdd"))\`
    * Adds a NEW column to the columnMapping
    * New column: {"include": true, "source": "", "target": "PeriodDimensionId", "dataType": "string", "transform": "F.date_format(F.col(\"Date\"), \"yyyyMMdd\")", "existing": false}
    * Keep all existing columns from .select() and add the new column
    * Can have multiple .withColumn() calls - add each as a new column
  - **HANDLE .withColumns() (plural) with dictionary:**
    * Example: \`.withColumns({"Amount": col("Amount").cast(DecimalType(24, 8)), "Date": col("Date").cast(DateType())})\`
    * Updates existing columns with new transformations/casts
    * For each key in dictionary: Find matching column and update its transform/dataType
    * If column doesn't exist, add it as new column
    * If .withColumns() block is empty, ignore it completely
  
- \`.filter(...)\` operations → **sql-query** node ALWAYS
  
  - **ALL FILTERS** → Convert to **sql-query** node with WHERE clause
    - Single condition: \`.filter(col("Status") == "Active")\` → \`SELECT * FROM source_df WHERE Status = 'Active'\`
    - Multiple conditions: \`.filter((col("A") == "X") & (col("B") == "Y"))\` → \`SELECT * FROM source_df WHERE A = 'X' AND B = 'Y'\`
    - OR conditions: \`.filter((col("A") == "X") | (col("B") == "Y"))\` → \`SELECT * FROM source_df WHERE A = 'X' OR B = 'Y'\`
    - Complex: \`.filter((col("A") == "X") & ((col("B") == "Y") | (col("C") == "Z")))\` → \`SELECT * FROM source_df WHERE A = 'X' AND (B = 'Y' OR C = 'Z')\`
  
  - **Conversion rules:**
    - Remove \`col("\` and \`")\` wrappers - just use column name
    - Convert operators: \`==\` → \`=\`, \`!=\` → \`!=\` or \`<>\`, \`&\` → \`AND\`, \`|\` → \`OR\`
    - Keep string literals with single quotes: \`"Active"\` → \`'Active'\`
    - Keep parentheses for grouping conditions
    - Always use \`SELECT * FROM {source_alias} WHERE {condition}\`
  
  - Example node output:
    {
      "type": "sql-query",
      "props": {
        "alias": "df_filtered",
        "sourceName": [{"id": "dndnode_1", "alias": "source_df", "type": "input-file"}],
        "queryText": "SELECT * FROM source_df WHERE Status = 'Active'"
      }
    }
    
- \`spark.sql("SELECT * FROM table WHERE condition")\` → **sql-query** node
  - Store full SQL query in queryText property
  - Extract alias from variable name
  - Parse FROM clause to identify sourceName (tables referenced)
  - Example: \`spark.sql("SELECT * FROM df WHERE Status = 'Active'")\` → queryText: "SELECT * FROM df WHERE Status = 'Active'"
  
- \`spark.sql(...)\` with complex SQL (joins, group by, etc.) → **sql-query** node
  - Store full SQL in queryText property
  - Parse FROM and JOIN clauses to populate sourceName array with all referenced tables
  - Use sql-query for all spark.sql() operations
  
- \`.join(...)\` operations → **data-merge** node
  - Extract joinType from parameters (left, right, inner, outer)
  - Identify leftInput and rightInput from source dataframes
  - Extract joinKey from join condition
  - **CRITICAL:** Use the FINAL column names from source nodes (after any .withColumnRenamed())
  - Example: If df1 renamed "AccountNumber" to "AccountDimensionId", use "AccountDimensionId" in join
  - **INLINE FILTERS IN JOINS:** If join has inline .filter() call, extract it as separate sql-query node:
    * Example: \`df1.join(df2.filter(col("Type") == "IS"), join_condition)\`
    * Create sql-query node: \`SELECT * FROM df2 WHERE Type = 'IS'\`
    * Give it alias like \`df2_is_filter\`
    * Chain: df2 → sql-query → join with df1
    * Example output:
      {
        "type": "sql-query",
        "props": {
          "alias": "df2_is_filter",
          "sourceName": [{"id": "dndnode_X", "alias": "df2", "type": "input-file"}],
          "queryText": "SELECT * FROM df2 WHERE Type = 'IS'"
        }
      }
  
- \`.crossJoin(...)\` operations → **data-merge** node with joinType "cross"
  - Creates Cartesian product (no join key needed)
  - Set joinType: "cross" or "cartesian"
  - No joinKey required for cross joins
  - Example: \`dimensions_df.crossJoin(PERIODDIMENSION)\`
  
- \`.groupBy(...).agg(...)\` operations → **sql-query** node
  - Convert to SQL with GROUP BY clause
  - Example: \`df.groupBy('A', 'B').agg(F.sum('Amount').alias('TotalAmount'))\` → \`SELECT A, B, SUM(Amount) AS TotalAmount FROM df GROUP BY A, B\`
  - Store in queryText property
  - Extract alias from variable name
  
- \`.union(...)\` or \`.unionByName(...)\` operations → **sql-query** node
  - Convert to SQL with UNION or UNION ALL
  - Example: \`df1.unionByName(df2)\` → \`SELECT * FROM df1 UNION ALL SELECT * FROM df2\`
  - Store in queryText property
  - Extract alias from variable name
  
- \`.where(...)\` operations → **sql-query** node (same as \`.filter(...)\` above)
  - Convert to SQL WHERE clause: \`SELECT * FROM {source_alias} WHERE {condition}\`
  - Follow same conversion rules as .filter() operations
  
- \`.distinct()\`, \`.fillna()\`, \`.sort()\`, \`.orderBy()\` - Include as part of the data-transform node
  - These don't change schema, but may be mentioned in description
  - If standalone (not chained with .select()), treat as data-transform that passes through all columns
  
- \`.drop(...)\` operations → **SKIP or data-transform** node
  - **IF drop is standalone (not chained with .select()):** SKIP the transform node entirely
    * Example: \`df2 = df1.drop("col")\` → Don't create node, connect downstream to df1 directly
    * Reason: Cannot populate columnMapping without knowing all source columns
  - **IF drop is chained with .select():** Include in the data-transform node
    * Example: \`df2 = df1.select("A", "B", "C").drop("C")\` → Create transform with columnMapping for A and B only
    * Remove dropped columns from the columnMapping
  - In general, prefer SKIPPING standalone .drop() operations unless you have full schema context
  
- \`.write.format(...).save(...)\` → **output-file** node
  - Extract alias/sourceName from the dataframe variable  
  - Set fileType based on .format() (parquet, csv, etc.)
  - Parse the .save() path to extract components:
    - If path is "s3://bucket-name/path/to/file.parquet" → set s3BucketName: "bucket-name", s3FilePath: "path/to/file.parquet", fileName: "file.parquet"
    - If path is "s3://\${s3_bucket_name}\${s3_prefix}/personal/" → set s3BucketName: "\${s3_bucket_name}", s3FilePath: "\${s3_prefix}/personal/", fileName: "personal.parquet" (use alias + fileType)
    - If path contains "/year=2024/" or similar partition → extract partitionKey: "year"
    - Otherwise extract bucket and path normally
  - Set fileTarget to "s3" if path starts with s3://, otherwise "local"
  - sourceName must be an object: {"id": "source_node_id", "alias": "source_alias", "type": "source_node_type"}

- \`.write.format("jdbc").options(...).save()\` → **output-database** node
  - Extract alias from the table name in dbtable option or use the targetTable name
  - Extract source dataframe from the variable calling .write (e.g., \`df_output.write...\` means source is df_output)
  - Extract targetTable from dbtable option in .options()
  - Extract metadata from comments above: dataBackbone, client, connection, database, credentials
  - Set client to "fabric-lakehouse" if code contains "# COMPATIBLE:" comments (Fabric notebook conversion), otherwise "glue" if not specified in comments
  - For fabric-lakehouse client: Set database from AZURE_FABRIC_LAKEHOUSE_NAME env variable (optional property for lakehouse name override)
  - sourceName must be an object: {"id": "source_node_id", "alias": "source_alias", "type": "source_node_type"}
  - Example comments: "# Data Backbone: value", "# Client: glue", "# Connection: sqlite_conn", "# Database: kpmg-low-code", "# Table: alwn_fsli", "# Credentials: cred_name"
  - Creates output-database with all metadata fields populated including targetTable: "alwn_fsli"

- \`.write.mode(...).saveAsTable("table_name")\` → **output-database** node
  - Extract alias from the table name argument (e.g., \`df.write.mode("overwrite").saveAsTable("TrialBalance")\` → targetTable: "TrialBalance")
  - Extract source dataframe from the variable calling .write (e.g., \`tb_df.write...\` means source is tb_df)
  - Extract targetTable from the saveAsTable argument (e.g., "TrialBalance")
  - Set client to "fabric-lakehouse" if code contains "# COMPATIBLE:" comments (Fabric notebook conversion), otherwise "glue" if not specified in comments
  - For fabric-lakehouse client: Set database from AZURE_FABRIC_LAKEHOUSE_NAME env variable (optional property for lakehouse name override)
  - Extract metadata from comments above: dataBackbone, client, connection, database, credentials
  - sourceName must be an object: {"id": "source_node_id", "alias": "source_alias", "type": "source_node_type"}
  - Creates output-database with all metadata fields populated including targetTable

- \`.unpersist()\` → **data-purge** node
  - Look for comment "# Purge: alias_name" immediately before the unpersist call to get the purge node alias
  - If no alias comment found, create alias like "purge_{dataframe_name}"
  - Extract target dataframe from variable calling .unpersist() (e.g., \`df_csldn_chars.unpersist()\`)
  - Set targetNode to reference the dataframe being purged: {"id": "source_node_id", "alias": "dataframe_name", "type": "source_node_type"}
  - Extract description from comment immediately before "# Purge:" comment if present
  - CRITICAL: Create edges to connect purge in the flow sequence:
    * Edge FROM the target dataframe TO the purge node
    * Edge FROM the purge node TO the next operation in code execution order
  - Example: If code has "# Purge: purge_df_csldn_chars", then \`df_csldn_chars.unpersist()\`, use "purge_df_csldn_chars" as the alias
  - Example edges: If code sequence is "df_csldn_chars = spark.sql(...)", then "df_csldn_chars.unpersist()", then "df_spstpq = spark.sql(... FROM df_csldn_chars ...)" → create edges: df_csldn_chars → purge_df_csldn_chars → df_spstpq

- \`s3.copy_object(...)\` → **replicate-file** node
  - Extract sourceS3BucketName from CopySource['Bucket']
  - Extract sourceS3FilePath from CopySource['Key']
  - Extract targetS3BucketName from Bucket parameter
  - Extract targetS3FilePath from Key parameter
  - Create alias like "replicate_{source_to_target}"
  - Example: \`s3.copy_object(CopySource={'Bucket': 'src', 'Key': 'file.csv'}, Bucket='tgt', Key='copy.csv')\` creates replicate-file node

**OUTPUT FORMAT:**
Return ONLY a JSON object in this exact format:

**EXAMPLE WITH VARIABLE REASSIGNMENTS:**
\`\`\`python
# Input code with reassignments:
df = spark.read.format("csv").load("s3://bucket/data.csv")
df = df.select("col1", "col2")
df = df.filter(col("col1") > 0)
df.write.format("parquet").save("s3://bucket/output.parquet")
\`\`\`

\`\`\`json
{
  "nodes": [
    {"id": "dndnode_1", "type": "input-file", "props": {"alias": "df_load", ...}},
    {"id": "dndnode_2", "type": "data-transform", "props": {"alias": "df_select", "sourceName": {"id": "dndnode_1", "alias": "df_load", ...}}},
    {"id": "dndnode_3", "type": "data-filter", "props": {"alias": "df", "sourceName": {"id": "dndnode_2", "alias": "df_select", ...}}},
    {"id": "dndnode_4", "type": "output-file", "props": {"alias": "output", "sourceName": {"id": "dndnode_3", "alias": "df", ...}}}
  ],
  "edges": [
    {"source": "dndnode_1", "target": "dndnode_2"},
    {"source": "dndnode_2", "target": "dndnode_3"},
    {"source": "dndnode_3", "target": "dndnode_4"}
  ]
}
\`\`\`

**EXAMPLE WITH INLINE FILTER IN JOIN:**
\`\`\`python
# Input code with inline filter:
account_dim = spark.read.format("parquet").load("s3://bucket/accounts.parquet")
transactions = spark.read.format("parquet").load("s3://bucket/transactions.parquet")
result = transactions.join(
    account_dim.filter(col("AccountType") == "Asset"),
    account_dim.AccountId == transactions.AccountId
)
\`\`\`

\`\`\`json
{
  "nodes": [
    {"id": "dndnode_1", "type": "input-file", "props": {"alias": "account_dim", ...}},
    {"id": "dndnode_2", "type": "input-file", "props": {"alias": "transactions", ...}},
    {"id": "dndnode_3", "type": "data-filter", "props": {
      "alias": "account_dim_asset_filter",
      "sourceName": {"id": "dndnode_1", "alias": "account_dim", "type": "input-file"},
      "attribute": {"entity": "account_dim", "attribute": "AccountType"},
      "operator": "is",
      "expression": "'Asset'"
    }},
    {"id": "dndnode_4", "type": "data-merge", "props": {
      "alias": "result",
      "joinType": "inner",
      "leftInput": {"id": "dndnode_2", "alias": "transactions", "type": "input-file"},
      "rightInput": {"id": "dndnode_3", "alias": "account_dim_asset_filter", "type": "data-filter"},
      "joinKey": "AccountId = AccountId"
    }}
  ],
  "edges": [
    {"source": "dndnode_1", "target": "dndnode_3"},
    {"source": "dndnode_3", "target": "dndnode_4"},
    {"source": "dndnode_2", "target": "dndnode_4"}
  ]
}
\`\`\`

**BASIC EXAMPLE:**
\`\`\`json
{
  "name": "flow_name_from_code_or_generic",
  "description": "Brief description of what the flow does",
  "nodes": [
    {
      "id": "dndnode_1",
      "type": "input-file",
      "props": {
        "alias": "input_personal",
        "fileName": "personal.csv",
        "fileType": "csv",
        "fileSource": "s3",
        "s3BucketName": "my-bucket",
        "s3FilePath": "data/personal.csv",
        "fileHasHeaders": "yes",
        "validated": true
      }
    },
    {
      "id": "dndnode_2",
      "type": "data-transform",
      "props": {
        "alias": "trans_personal",
        "sourceName": {
          "id": "dndnode_1",
          "alias": "input_personal",
          "type": "input-file"
        },
        "columnMapping": [
          {
            "include": true,
            "source": "customer_id",
            "target": "customer_id",
            "dataType": "string",
            "dataLength": "",
            "dataPrecision": "",
            "transform": "",
            "existing": true
          },
          {
            "include": true,
            "source": "name",
            "target": "name",
            "dataType": "string",
            "dataLength": "",
            "dataPrecision": "",
            "transform": "",
            "existing": true
          }
        ],
        "validated": true
      }
    },
    {
      "id": "dndnode_3",
      "type": "data-filter",
      "props": {
        "alias": "filter_personal",
        "sourceName": {
          "id": "dndnode_2",
          "alias": "trans_personal",
          "type": "data-transform"
        },
        "attribute": {
          "entity": "trans_personal",
          "attribute": "customer_id"
        },
        "operator": "is not",
        "expression": "''",
        "dataModelAttributes": [
          {
            "name": "[trans_personal.customer_id]",
            "value": {
              "entity": "trans_personal",
              "attribute": "customer_id"
            }
          },
          {
            "name": "[trans_personal.name]",
            "value": {
              "entity": "trans_personal",
              "attribute": "name"
            }
          }
        ],
        "validated": true
      }
    },
    {
      "id": "dndnode_4",
      "type": "output-file",
      "props": {
        "alias": "output_personal",
        "sourceName": {
          "id": "dndnode_3",
          "alias": "filter_personal",
          "type": "data-filter"
        },
        "fileType": "parquet",
        "fileTarget": "s3",
        "fileName": "personal.parquet",
        "s3BucketName": "\${s3_bucket_name}",
        "s3FilePath": "\${s3_prefix}/personal/",
        "validated": true
      }
    }
  ],
  "edges": [
    {"source": "dndnode_1", "target": "dndnode_2"},
    {"source": "dndnode_2", "target": "dndnode_3"},
    {"source": "dndnode_3", "target": "dndnode_4"}
  ]
}
\`\`\`

**CRITICAL REQUIREMENTS:**
- Node IDs must be sequential: dndnode_1, dndnode_2, dndnode_3, etc.
- **UNIQUE NODE ALIASES**: Each node MUST have a unique alias. If a variable is reassigned multiple times, treat each assignment as a separate node
  * Example: \`df = spark.read(...)\` creates node with alias "df_1"
  * Then: \`df = df.select(...)\` creates node with alias "df_2" (or just "df" if it's the final use)
  * Track variable reassignments and ensure no duplicate aliases in the output JSON
- Edges connect source → target based on dataframe dependencies (look at variable assignments)
- Example: \`trans_personal = input_personal.select(...)\` creates edge from input_personal node to trans_personal node
- IMPORTANT FOR MULTI-CONDITION FILTERS:
  * When .filter() has multiple conditions with & (AND): Create separate chained data-filter nodes
  * Example: \`df.filter((col("A") == 1) & (col("B") == 2))\` creates TWO nodes
  * First node: attribute="A", operator="is", expression="1", alias="df_1"
  * Second node: attribute="B", operator="is", expression="2", alias="df"
  * Edge: df_1 → df
  * When .filter() has | (OR) or complex nested conditions: Use sql-query node instead
- IMPORTANT FOR DATA-PURGE EDGES:
  * data-purge nodes need TWO edges:
  * 1. INCOMING edge from the dataframe being purged (e.g., df_csldn_chars → purge_df_csldn_chars)
  * 2. OUTGOING edge to the next operation that follows the unpersist() in the code sequence
  * Example: If code has "df_csldn_chars = spark.sql(...)", then "df_csldn_chars.unpersist()", then "df_spstpq = spark.sql(... FROM df_csldn_chars ...)" → create edges: df_csldn_chars → purge_df_csldn_chars, AND purge_df_csldn_chars → df_spstpq
  * Purge nodes act as flow control points in the execution sequence
- Only include properties that are NOT null (except validated: true and required columnMapping fields)
- Supported node types: input-file, input-database, data-transform, data-filter, sql-query, data-merge, output-file, output-database, data-purge, replicate-file
- For data-transform nodes, parse columnMapping from .select() and .cast() operations carefully
- ALL columns in .select() must be included in columnMapping array
- Column dataType mapping: StringType() → "string", IntegerType() → "numeric", DecimalType() → "numeric", DateType() → "date", BooleanType() → "boolean"
- For data-filter nodes:
  - Single condition: ONE attribute/operator/expression
  - Multiple conditions with & (AND): Create MULTIPLE chained data-filter nodes
  - Multiple conditions with | (OR): Convert to sql-query node
  - Parse condition to extract attribute (entity and attribute name)
  - Map operators: == → "is", != → "is not", <> → "is not", > → "is more than", < → "is less than", etc.
  - dataModelAttributes must include ALL columns from the source node (get from source node's columnMapping or dataModelAttributes)
  - Each entry format: {"name": "[entity.column]", "value": {"entity": "entity", "attribute": "column"}}
  - When chaining filters for multi-condition AND: First filter's dataModelAttributes come from original source, subsequent filters copy from previous filter
- For input-database nodes: Store full SQL query in queryText property
- For output-database nodes: Extract targetTable from dbtable option in .options()
- For data-purge nodes: Reference the dataframe being unpersisted in targetNode property
- For sql-query nodes with createOrReplaceTempView: Store the full SQL query in queryText property
- sourceName in data-transform, data-filter, sql-query, and output-file nodes must be an object: {"id": "source_node_id", "alias": "source_alias", "type": "source_node_type"}
- **HANDLE VARIABLE REASSIGNMENTS**: When parsing code like:
  * \`df = spark.read.load(...)\` → Create node "df_load" or "df_1"
  * \`df = df.select(...)\` → Create node "df_select" or "df_2", sourceName references previous "df_load"
  * \`df = df.filter(...)\` → Create node "df" (final), sourceName references previous "df_select"
  * Use descriptive suffixes (_load, _select, _filter, _1, _2, etc.) to ensure uniqueness
  * The LAST operation using a variable name can keep the original name without suffix
- Maintain the execution order from the PySpark code
- For output-file nodes, extract partitionKey from path patterns like "year=2024" → partitionKey: "year"
- For S3 paths with variables like \${s3_bucket_name}, preserve them exactly as-is in s3BucketName and s3FilePath

**PYSPARK CODE TO PARSE:**

\`\`\`python
${pysparkCode}
\`\`\`

Return ONLY the JSON object, no explanations or additional text.`;
}

module.exports = {
    buildPySparkParsingPrompt
};
