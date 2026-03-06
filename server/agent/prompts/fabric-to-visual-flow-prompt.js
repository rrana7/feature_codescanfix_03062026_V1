// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Builds the AI prompt for converting Fabric notebooks to Visual Flow format
 * @param {string} fabricNotebookCode - The Fabric notebook code to convert
 * @param {object} options - Conversion options
 * @returns {string} Complete prompt for Claude
 */
function buildFabricConversionPrompt(fabricNotebookCode, options = {}) {
    const { 
        preserveComments = true,
        includeSparkInit = true 
    } = options;

    return `You are an expert PySpark code converter. Your task is to convert Microsoft Fabric notebook code into a format compatible with a visual data flow system.

**INPUT FORMAT:**
The input is a Fabric notebook with:
- \`# METADATA\` and \`# META {...}\` blocks
- \`# CELL ********************\` markers
- \`# MARKDOWN\` sections
- Fabric-specific utilities (\`_utils_delta_crud\`, \`_utils_perioddim_merger\`, etc.)
- Lakehouse operations (\`read_delta_table_from_lakehouse\`, \`create_at_lakehouse\`)
- Magic commands (\`%run\`)

**OUTPUT FORMAT:**
Convert to clean Python code with:
- **Node-type annotations** as comments (e.g., \`# COMPATIBLE: input-table nodes\`)
- **SQL-based operations** instead of DataFrame API where applicable
- **Platform-agnostic database I/O** - Use spark.table() for reads and saveAsTable() for writes
- **No Fabric-specific utilities** - self-contained code
- **No metadata blocks** - clean Python only

**CONVERSION RULES:**

**1. Remove Fabric Artifacts:**
- ❌ Remove: \`# METADATA\`, \`# META {...}\`, \`# CELL\`, \`# MARKDOWN\` blocks
- ❌ Remove: \`%run\` magic commands
- ❌ Remove: Fabric utility imports and initializations (\`_utils\`, \`_utils_delta_crud\`, etc.)
- ❌ Remove: Error handling with \`job_log\`, email notifications, \`try/except\` blocks with logging
- ❌ Remove: Parameter validation, job tracking, audit logging
- ✅ Keep: Core business logic and PySpark operations
- ✅ Keep: Import statements for PySpark (Window, functions, types)

**2. Data I/O Conversion:**

**BEFORE (Fabric Lakehouse Read):**
\`\`\`python
df = _utils_delta_crud.read_delta_table_from_lakehouse(
    lakehouse_name=_LAKEHOUSE_NAME, 
    table_name=ACCOUNT_TABLE_NAME
)
\`\`\`

**AFTER (Visual Flow Input):**
\`\`\`python
# COMPATIBLE: input-table nodes
account_dim = spark.table("AccountDimensions")
\`\`\`

**BEFORE (Fabric Lakehouse Write):**
\`\`\`python
_utils_delta_crud.create_at_lakehouse(
    data=trialbalance_df, 
    table_name=TB_TABLE_NAME, 
    lakehouse_name=_LAKEHOUSE_NAME, 
    overwrite=True
)
\`\`\`

**AFTER (Visual Flow Output):**
\`\`\`python
# COMPATIBLE: output-table node
trialbalance_df.write.mode("overwrite").saveAsTable("TrialBalance")
\`\`\`

**3. DataFrame Operations → SQL Conversion:**

**GroupBy + Aggregation:**
BEFORE:
\`\`\`python
df.groupBy(['col1', 'col2', 'col3']) \\
    .agg(F.sum('Amount').alias('Amount'))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node
df.createOrReplaceTempView("temp_table")
result = spark.sql("""
    SELECT 
        col1, col2, col3,
        SUM(Amount) as Amount
    FROM temp_table
    GROUP BY col1, col2, col3
""")
\`\`\`

**Window Functions:**
BEFORE:
\`\`\`python
from pyspark.sql.window import Window
w = Window.partitionBy('col1', 'col2') \\
    .orderBy('Date') \\
    .rowsBetween(Window.unboundedPreceding, 0)

df = df.withColumn('RunningTotal', F.sum('Amount').over(w))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - Window Functions
df.createOrReplaceTempView("temp_table")
result = spark.sql("""
    SELECT *,
        SUM(Amount) OVER (
            PARTITION BY col1, col2 
            ORDER BY Date 
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) as RunningTotal
    FROM temp_table
""")
\`\`\`

**Window Functions with LAG for Beginning Balance:**
BEFORE:
\`\`\`python
windowSpec = Window.partitionBy("EntityDimensionId", "AccountDimensionId").orderBy("PeriodDimensionId")
df_tb_calc = df.withColumn("BeginningBalance", lag("Amount", 1).over(windowSpec)).fillna(0)
df_tb_calc = df_tb_calc.withColumn("BeginningBalance", coalesce(df_tb_calc["BeginningBalance"], lit(0)))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - LAG window function for running balances
df.createOrReplaceTempView("source_data")
df_with_balances = spark.sql("""
    SELECT *,
        COALESCE(
            LAG(Amount, 1) OVER (
                PARTITION BY EntityDimensionId, AccountDimensionId 
                ORDER BY PeriodDimensionId
            ),
            0
        ) as BeginningBalance
    FROM source_data
""")
\`\`\`

**CrossJoin:**
BEFORE:
\`\`\`python
df_cross = df1.crossJoin(df2)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - CROSS JOIN
df1.createOrReplaceTempView("table1")
df2.createOrReplaceTempView("table2")
result = spark.sql("""
    SELECT * 
    FROM table1 
    CROSS JOIN table2
""")
\`\`\`

**Joins:**
BEFORE:
\`\`\`python
result = df1.join(df2, on="key_column", how="left")
\`\`\`

AFTER (Option 1 - Keep DataFrame API for simple joins):
\`\`\`python
# COMPATIBLE: data-merge node
result = df1.join(df2, on="key_column", how="left")
\`\`\`

AFTER (Option 2 - SQL for complex joins):
\`\`\`python
# COMPATIBLE: data-merge node
df1.createOrReplaceTempView("table1")
df2.createOrReplaceTempView("table2")
result = spark.sql("""
    SELECT table1.*, table2.extra_column
    FROM table1
    LEFT JOIN table2 ON table1.key_column = table2.key_column
""")
\`\`\`

**Inner Joins for Filtering:**
When a join is used to filter data (e.g., join with filtered dimension table):
\`\`\`python
# COMPATIBLE: data-merge node - Join with Account Dimensions for IS accounts
je_with_account = je_lines.join(
    account_dim.filter(col("FinancialStatementTypeId") == "IS"),
    on="AccountDimensionId",
    how="inner"  # Inner join to get only IS accounts
)
\`\`\`

**Union Operations:**
BEFORE:
\`\`\`python
result = df1.unionByName(df2, allowMissingColumns=True)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-merge node - Union
result = df1.union(df2)
\`\`\`

**4. Node Type Annotations:**

Add comments before each logical operation:

- \`# COMPATIBLE: input-table nodes\` - Reading data from database tables
- \`# COMPATIBLE: output-table node\` - Writing data to database tables
- \`# COMPATIBLE: data-transform node\` - Select, rename, cast columns
- \`# COMPATIBLE: data-filter node\` - Filter/where operations
- \`# COMPATIBLE: data-merge node\` - Join operations
- \`# COMPATIBLE: sql-query node\` - SQL operations (GROUP BY, WINDOW, CROSS JOIN, etc.)

**5. Utility Function Handling:**

**Remove custom utilities but preserve logic:**
- \`_utils_perioddim_merger.filter_lastdayflag()\` → \`.filter((F.col('LastDayFlag') == "Y"))\`
- \`_utils_table_name.generate_table_name()\` → **PRESERVE the table name variable** (e.g., ACCOUNT_TABLE_NAME, JE_LINE_ITEM_TABLE_NAME)
- \`_utils.validate_required_parameters()\` → Remove
- \`_utils_perioddim_merger.detect_period_format()\` → Remove or simplify with comment
- Custom dimension lists (\`_utils_appdb_helper.generate_custom_dimension_list()\`) → Use example list

**Table Name Variables:**
BEFORE:
\`\`\`python
# Table names
ACCOUNT_TABLE_NAME = utils_table_name.generate_table_name(instance_name = instance_name, table_name = _utils._ACCOUNTDIMENSIONS_TABLE_NAME)
JE_LINE_ITEM_TABLE_NAME = utils_table_name.generate_table_name(instance_name = instance_name, table_name = _utils._JOURNALENTRYLINEITEM_TABLE_NAME)

# Reading
df_account_dim = spark.read.format("delta")\\\\
    .load(f"{_utils.get_lakehouse_absolute_path(lakehouse_name = _LAKEHOUSE)}Tables/{ACCOUNT_TABLE_NAME}")
    
# Writing    
_utils_delta_crud.create_at_lakehouse(data=df, table_name=JE_LINE_ITEM_TABLE_NAME, lakehouse_name=_LAKEHOUSE)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Preserve table name variables (format: INSTANCE_LAYER_TableName_Version)
# Example format: SPINDLE_ETL_CUSTOM_AccountDimensions_0002
ACCOUNT_TABLE_NAME = "SPINDLE_ETL_CUSTOM_AccountDimensions_0002"
JE_LINE_ITEM_TABLE_NAME = "SPINDLE_ETL_CUSTOM_JournalEntryLineItem_0002"

# COMPATIBLE: input-table nodes - Use table name variable
account_dim = spark.table(ACCOUNT_TABLE_NAME)

# COMPATIBLE: output-table node - Use table name variable
df.write.mode("overwrite").saveAsTable(JE_LINE_ITEM_TABLE_NAME)
\`\`\`

**IMPORTANT: Table Name Format Preservation**
- If the Fabric notebook defines table name variables (e.g., ACCOUNT_TABLE_NAME, TB_TABLE_NAME), KEEP them as variables
- Use the SAME variable name in spark.table() and saveAsTable() calls
- This preserves the versioned table naming convention (e.g., SPINDLE_ETL_CUSTOM_TableName_0002)
- Do NOT simplify to just "AccountDimensions" - keep the full versioned name

**6. Special Cases:**

**Excel File Reading with Pandas:**
BEFORE:
\`\`\`python
df_excel = pd.read_excel(excel_path, sheet_name=sheet_name, header=1)
spark_excel_df = spark.createDataFrame(df_excel)
spark_excel_df = spark_excel_df.withColumn('Amount', col('Amount').cast(DecimalType(24, 8)))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: input-table nodes - Excel reading
# Note: For visual flow, Excel files should be pre-loaded to a staging table
df = spark.table("staging_excel_data")

# COMPATIBLE: data-transform node - Type conversion
df = df.withColumn("Amount", col("Amount").cast(DecimalType(24, 8))) \\
    .withColumn("Scenario", col("Scenario").cast(StringType())) \\
    .withColumn("Period", col("Period").cast(StringType()))
\`\`\`

**Reading from Multiple Lakehouses (L3 vs L4):**
BEFORE:
\`\`\`python
dim_l4_df = _utils_delta_crud.read_delta_table_from_lakehouse(
    lakehouse_name=_LAKEHOUSE_NAME_L4, 
    table_name=dimension_name
)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: input-table nodes - Read from L4 layer
# Use database.table syntax or catalog.schema.table for multi-lakehouse access
dim_df = spark.table(f"l4_lakehouse.{dimension_name}")
# Alternative: spark.sql(f"SELECT * FROM l4_lakehouse.{dimension_name}")
\`\`\`

**Lookup Table Joins to Replace IDs with Business Keys:**
BEFORE (Complex pattern with lookups):
\`\`\`python
lookup_df = _utils_delta_crud.read_delta_table_from_lakehouse(
    lakehouse_name=_LAKEHOUSE_NAME_L4, 
    table_name=lookup_name
)
lookup_for_join = lookup_df.select('Id', 'Value')
result_df = dim_df.join(
    lookup_for_join,
    dim_df[fk_column_name] == lookup_for_join['Id'],
    'left'
).drop(fk_column_name).withColumnRenamed('Value', fk_column_name).drop('Id')
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: input-table nodes - Read lookup table
lookup_df = spark.table(f"l4_lakehouse.{lookup_name}")

# COMPATIBLE: data-merge node - Replace ID with business key
dim_df.createOrReplaceTempView("dim_temp")
lookup_df.select("Id", "Value").createOrReplaceTempView("lookup_temp")

result_df = spark.sql("""
    SELECT 
        dim_temp.*,
        lookup_temp.Value as """ + fk_column_name + """
    FROM dim_temp
    LEFT JOIN lookup_temp ON dim_temp.""" + fk_column_name + """ = lookup_temp.Id
""").drop(fk_column_name + "_old")
\`\`\`

Or keep simple for DataFrame API:
\`\`\`python
# COMPATIBLE: data-merge node - Join to replace FK with value
lookup_for_join = lookup_df.select(col("Id"), col("Value").alias(fk_column_name + "_new"))
result_df = dim_df.join(lookup_for_join, dim_df[fk_column_name] == lookup_for_join["Id"], "left") \\
    .drop(fk_column_name, "Id") \\
    .withColumnRenamed(fk_column_name + "_new", fk_column_name)
\`\`\`

**Dictionary-Based Dimension to Lookup Mapping:**
BEFORE:
\`\`\`python
dimension_to_lookups = {
    'AccountDimensions': ['AccountType', 'FinancialStatementType'],
    'EntityDimensions': ['EntityType', 'Region']
}
for dimension_name in dim_list:
    lookups_for_dimension = dimension_to_lookups.get(dimension_name, [])
    for lookup_name in lookups_for_dimension:
        # Process each lookup
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Keep dictionary structure for configuration
dimension_to_lookups = {
    'AccountDimensions': ['AccountType', 'FinancialStatementType'],
    'EntityDimensions': ['EntityType', 'Region']
}

# Process each dimension with its lookups
for dimension_name, lookup_list in dimension_to_lookups.items():
    # COMPATIBLE: input-table nodes
    dim_df = spark.table(f"l4_lakehouse.{dimension_name}")
    
    for lookup_name in lookup_list:
        # Process lookup join (see pattern above)
\`\`\`

**Iterative Lookup Replacement (Multiple FKs in Same Table):**
BEFORE (Complex pattern - replace multiple FK columns with values from different lookup tables):
\`\`\`python
lookups_for_dimension = ['AccountType', 'FinancialStatementType', 'AccountCategory']

for lookup_name in lookups_for_dimension:
    fk_column_name = f"{lookup_name}Id"
    
    if fk_column_name not in dim_df.columns:
        continue
    
    lookup_df = _utils_delta_crud.read_delta_table_from_lakehouse(lakehouse_name=_LAKEHOUSE_NAME_L4, table_name=lookup_name)
    lookup_for_join = lookup_df.select('Id', 'Value')
    
    dim_df = dim_df.join(lookup_for_join, dim_df[fk_column_name] == lookup_for_join['Id'], 'left') \\
        .drop(fk_column_name) \\
        .withColumnRenamed('Value', fk_column_name) \\
        .drop('Id')
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Process multiple lookup replacements
lookups_for_dimension = ['AccountType', 'FinancialStatementType', 'AccountCategory']

for lookup_name in lookups_for_dimension:
    fk_column_name = f"{lookup_name}Id"
    
    # Check if column exists before processing
    if fk_column_name not in dim_df.columns:
        continue
    
    # COMPATIBLE: input-table nodes - Read lookup table
    lookup_df = spark.table(f"l4_lakehouse.{lookup_name}")
    
    # COMPATIBLE: data-merge node - Replace FK with business key
    # Create unique aliases to avoid column name conflicts in the loop
    lookup_for_join = lookup_df.select(
        col("Id").alias(f"{lookup_name}_Id"),
        col("Value").alias(f"{lookup_name}_Value")
    )
    
    dim_df = dim_df.join(
        lookup_for_join,
        col(fk_column_name) == col(f"{lookup_name}_Id"),
        'left'
    ).drop(fk_column_name, f"{lookup_name}_Id") \\
     .withColumnRenamed(f"{lookup_name}_Value", fk_column_name)

# COMPATIBLE: output-table node - Write final dimension with business keys
dim_df.write.mode("overwrite").saveAsTable(f"l3_lakehouse.{dimension_name}")
\`\`\`

**Custom Dimension Lists (Dynamic Columns):**
BEFORE:
\`\`\`python
_CUSTOM_DIM_LIST = _utils_appdb_helper.generate_custom_dimension_list()
columns = ['ScenarioDimensionId', 'Amount'] + _CUSTOM_DIM_LIST
\`\`\`

AFTER:
\`\`\`python
# Define custom dimensions (example - adjust based on actual schema)
CUSTOM_DIM_LIST = ['ProfitCenterDimensionId', 'CostCenterDimensionId']
columns = ['ScenarioDimensionId', 'Amount'] + CUSTOM_DIM_LIST
\`\`\`

**Reading from Lakehouse with .drop() chained:**
BEFORE:
\`\`\`python
df_account_dim = spark.read.format("delta")\\
    .load(f"{_utils.get_lakehouse_absolute_path(lakehouse_name = _LAKEHOUSE)}Tables/{ACCOUNT_TABLE_NAME}").drop('CurrencyLayerDimensionId')
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: input-table nodes
account_dim = spark.table("AccountDimensions")

# COMPATIBLE: data-transform node - Drop unwanted column
account_dim = account_dim.drop("CurrencyLayerDimensionId")
\`\`\`

**Checking DataFrame isEmpty():**
BEFORE:
\`\`\`python
if df_account_dim.rdd.isEmpty():
    raise Exception(f"{_LAKEHOUSE}.accountdimensions is empty")
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Keep data validation checks as-is
if account_dim.count() == 0:
    print("Warning: AccountDimensions table is empty")
\`\`\`

**Multiple Aggregations with Conditional Counts:**
BEFORE:
\`\`\`python
df_je_is_agg = df_je_is.groupBy('PeriodDimensionId', 'EntityDimensionId', 'CurrencyLayerDimensionId')\\
    .agg(F.sum(F.col('Amount')).alias('Amount_je_is'), F.sum(when(F.col('AccountTypeId') == "ISCLS", 1).otherwise(0)).alias('ISCLS_count'))\\
    .select('PeriodDimensionId','EntityDimensionId', 'CurrencyLayerDimensionId', 'Amount_je_is','ISCLS_count')
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - Aggregation with conditional count
df_je_is.createOrReplaceTempView("je_is_temp")
df_je_is_agg = spark.sql("""
    SELECT 
        PeriodDimensionId,
        EntityDimensionId,
        CurrencyLayerDimensionId,
        SUM(Amount) as Amount_je_is,
        SUM(CASE WHEN AccountTypeId = 'ISCLS' THEN 1 ELSE 0 END) as ISCLS_count
    FROM je_is_temp
    GROUP BY PeriodDimensionId, EntityDimensionId, CurrencyLayerDimensionId
""")
\`\`\`

**GroupBy with .sum() shorthand:**
BEFORE:
\`\`\`python
df_agg_earning_closeout = df_je_items.groupBy(_CORE_AGG_COLUMNS + ['JournalEntryHeaderId']).sum("Amount").withColumns({
    'AccountDimensionId': F.lit(acc_dim_id_ISCLS),
    'Amount': F.col("sum(Amount)") * -1
})
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - GroupBy aggregation
df_je_items.createOrReplaceTempView("je_items_temp")
df_agg_earning_closeout = spark.sql("""
    SELECT 
        JournalEntryHeaderVersionId,
        ScenarioDimensionId,
        PeriodDimensionId,
        EntityDimensionId,
        CurrencyLayerDimensionId,
        JournalEntryHeaderId,
        SUM(Amount) * -1 as Amount
    FROM je_items_temp
    GROUP BY JournalEntryHeaderVersionId, ScenarioDimensionId, PeriodDimensionId, 
             EntityDimensionId, CurrencyLayerDimensionId, JournalEntryHeaderId
""")

# COMPATIBLE: data-transform node - Add account dimension
df_agg_earning_closeout = df_agg_earning_closeout.withColumn('AccountDimensionId', lit(acc_dim_id_ISCLS))
\`\`\`

**Dynamic Account Lookups:**
Keep DataFrame API for simple lookups - these are data-driven and should NOT be hardcoded:
BEFORE:
\`\`\`python
acc_dim_id_ISCLS = df_account_dim.select("AccountNumber").filter((F.col("AccountTypeId")=="ISCLS")).collect()[0][0]
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Keep DataFrame API for lookups - values are data-driven
acc_dim_id_ISCLS = account_dim.filter(col("AccountTypeId") == "ISCLS").select("AccountNumber").first()[0]
acc_dim_id_CYE = account_dim.filter(col("AccountTypeId") == "CYE").select("AccountNumber").first()[0]
\`\`\`

Or use Spark SQL if multiple lookups:
\`\`\`python
# COMPATIBLE: SQL alternative for account lookups
account_dim.createOrReplaceTempView("account_dim_temp")
acc_dim_id_ISCLS = spark.sql("SELECT AccountNumber FROM account_dim_temp WHERE AccountTypeId = 'ISCLS'").first()[0]
acc_dim_id_CYE = spark.sql("SELECT AccountNumber FROM account_dim_temp WHERE AccountTypeId = 'CYE'").first()[0]
\`\`\`

**Reading from Lakehouse with .drop() chained:**
BEFORE:
\`\`\`python
df_account_dim = spark.read.format("delta")\\\n    .load(f"{_utils.get_lakehouse_absolute_path(lakehouse_name = _LAKEHOUSE)}Tables/{ACCOUNT_TABLE_NAME}").drop('CurrencyLayerDimensionId')
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: input-table nodes
account_dim = spark.table("AccountDimensions")

# COMPATIBLE: data-transform node - Drop unwanted column
account_dim = account_dim.drop("CurrencyLayerDimensionId")
\`\`\`

**Checking DataFrame isEmpty():**
BEFORE:
\`\`\`python
if df_account_dim.rdd.isEmpty():
    raise Exception(f"{_LAKEHOUSE}.accountdimensions is empty")
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Keep data validation checks as-is
if account_dim.count() == 0:
    print("Warning: AccountDimensions table is empty")
\`\`\`

**Multiple Aggregations with Different Filters:**
BEFORE:
\`\`\`python
df_je_is_agg = df_je_is.groupBy('PeriodDimensionId', 'EntityDimensionId', 'CurrencyLayerDimensionId')\\\n    .agg(F.sum(F.col('Amount')).alias('Amount_je_is'), F.sum(when(F.col('AccountTypeId') == "ISCLS", 1).otherwise(0)).alias('ISCLS_count'))\\\n    .select('PeriodDimensionId','EntityDimensionId', 'CurrencyLayerDimensionId', 'Amount_je_is','ISCLS_count')
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - Aggregation with conditional count
df_je_is.createOrReplaceTempView("je_is_temp")
df_je_is_agg = spark.sql("""
    SELECT 
        PeriodDimensionId,
        EntityDimensionId,
        CurrencyLayerDimensionId,
        SUM(Amount) as Amount_je_is,
        SUM(CASE WHEN AccountTypeId = 'ISCLS' THEN 1 ELSE 0 END) as ISCLS_count
    FROM je_is_temp
    GROUP BY PeriodDimensionId, EntityDimensionId, CurrencyLayerDimensionId
""")
\`\`\`

**Metadata Columns with lit():**
BEFORE:
\`\`\`python
df = df.withColumn("EtlJobId", F.lit(job_id))
df = df.withColumn("EtlExtractId", F.lit(extract_id))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-transform node - Add metadata columns
df = df.select(
    col("*"),
    lit("job123").alias("EtlJobId"),
    lit("extract456").alias("EtlExtractId"),
    lit("Y").alias("SysGenerated"),
    lit("IS Close").alias("SysProcess")
)
\`\`\`

**Technical/Audit Columns (EtlJobId, CreatedOn, etc.):**
BEFORE:
\`\`\`python
df = df.withColumn('EtlExtractId', F.lit(extract_id)) \\
    .withColumn('EtlInstanceName', F.lit(instance_name)) \\
    .withColumn('EtlJobId', F.lit(job_id)) \\
    .withColumn('IsManual', F.lit(False)) \\
    .withColumn('CreatedOn', F.lit(current_timestamp())) \\
    .withColumn('CreatedBy', F.lit(user_id)) \\
    .withColumn('UpdatedOn', F.lit(current_timestamp())) \\
    .withColumn('UpdatedBy', F.lit(user_id)) \\
    .withColumn('EtlUserId', F.lit(user_id)) \\
    .withColumn('EtlGuid', F.lit('NONE'))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-transform node - Add technical/audit columns
from pyspark.sql.functions import current_timestamp

df = df.withColumn('EtlExtractId', lit('extract123')) \\
    .withColumn('EtlInstanceName', lit('SPINDLE_PBC')) \\
    .withColumn('EtlJobId', lit('job456')) \\
    .withColumn('IsManual', lit(False)) \\
    .withColumn('CreatedOn', current_timestamp()) \\
    .withColumn('CreatedBy', lit('user789')) \\
    .withColumn('UpdatedOn', current_timestamp()) \\
    .withColumn('UpdatedBy', lit('user789'))
\`\`\`

**GUID Handling and Lineage Tracking:**
BEFORE (Complex GUID operations):
\`\`\`python
_utils_delta_log.prepare_guids_new_load(extract_id=extract_id, instance_name=instance_name, lakehouse_name=lake_house_name, table_name=table_name)
df = _utils_delta_log.insert_and_handle_guids(df_source=df, job_id=job_id, extract_id=extract_id, layer=_LAYER, ...)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: Remove GUID/lineage tracking - handled outside visual flow
# Just write the data
df.write.mode("overwrite").saveAsTable("output_table")
\`\`\`

**7. PRESERVE DataFrame Operation Chains:**

**CRITICAL: Keep these DataFrame operations EXACTLY as-is - DO NOT convert to SQL:**

**Variable Reassignment - Create Unique Names:**
When a DataFrame is reassigned, create intermediate variables with unique suffixes:
\`\`\`python
# BEFORE (Fabric with reassignment):
ACCOUNTDIMENSION = _utils_delta_crud.read_delta_table_from_lakehouse(...)
ACCOUNTDIMENSION = ACCOUNTDIMENSION.select('AccountNumber', 'AccountTypeId').withColumnRenamed("AccountNumber", "AccountDimensionId")

# AFTER (Unique variable names):
ACCOUNTDIMENSION_raw = spark.table("AccountDimensions")
ACCOUNTDIMENSION = ACCOUNTDIMENSION_raw.select('AccountNumber', 'AccountTypeId').withColumnRenamed("AccountNumber", "AccountDimensionId")
\`\`\`

**Column Renames:**
\`\`\`python
# PRESERVE: Column renames are critical for downstream joins
df_transformed = df.select('AccountNumber', 'AccountTypeId') \\
    .withColumnRenamed("AccountNumber", "AccountDimensionId")

# Multiple renames
df_renamed = df.withColumnRenamed("Id", "JournalEntryHeaderId") \\
    .withColumnRenamed("Name", "JournalEntryHeaderName")
\`\`\`

**Adding New Columns:**
\`\`\`python
# PRESERVE: New column calculations
df = df.withColumn("PeriodDimensionId", F.date_format(F.col("Date"), "yyyyMMdd"))
df = df.withColumn("BeginningBalance", F.col("EndingBalance") - F.col("Amount"))
\`\`\`

**Bulk Column Updates:**
\`\`\`python
# PRESERVE: Casting multiple columns
df = df.withColumns({
    "Amount": col("Amount").cast(DecimalType(24, 8)),
    "BeginningBalance": col("BeginningBalance").cast(DecimalType(24, 8)),
    "EndingBalance": col("EndingBalance").cast(DecimalType(24, 8))
})
\`\`\`

**Dropping Columns:**
\`\`\`python
# PRESERVE: Drop operations
df = df.drop("Date", "FiscalYear", "FiscalPeriodName")
\`\`\`

**Filter Operations (where/filter):**
\`\`\`python
# PRESERVE: Both .where() and .filter() are equivalent
df = df.filter(col("SysGenerated") == "Y")
df = df.where((F.col("Active") == "1") | (F.col("Active") == "Y"))

# Multiple conditions
df = df.filter((col("SysGenerated") == "Y") & (col("SysProcess") == "IS Close"))
\`\`\`

**Sorting:**
\`\`\`python
# PRESERVE: sort() and orderBy() operations
df = df.sort("Date")
df = df.orderBy(col("Amount").desc())
\`\`\`

**Distinct and Deduplication:**
\`\`\`python
# PRESERVE: distinct() operation
df = df.select(['col1', 'col2', 'col3']).distinct()
\`\`\`

**Fill NA / Replace Nulls:**
\`\`\`python
# PRESERVE: fillna operations
df = df.fillna(0).fillna('0')
df = df.fillna({'Amount': 0, 'Description': 'N/A'})
\`\`\`

**Cross Joins:**
\`\`\`python
# PRESERVE: crossJoin operations - DO NOT convert to SQL unless complex
dimensions_df = dimensions_df.crossJoin(PERIODDIMENSION)
\`\`\`

**Multiple Operations Chained:**
\`\`\`python
# PRESERVE: Complete chain - use unique intermediate names to avoid duplicates
ACCOUNTDIMENSION_raw = spark.table("AccountDimensions")
ACCOUNTDIMENSION = ACCOUNTDIMENSION_raw.select('AccountNumber', 'AccountTypeId', 'FinancialStatementTypeId') \\
    .withColumnRenamed("AccountNumber", "AccountDimensionId")

PERIODDIMENSION_raw = spark.table("PeriodDimensions")
PERIODDIMENSION_filtered = PERIODDIMENSION_raw.filter(col("LastDayFlag") == "Y")
PERIODDIMENSION = PERIODDIMENSION_filtered.select('Name', 'Date', 'FiscalPeriodName', 'FiscalYear') \\
    .withColumn("PeriodDimensionId", F.date_format(F.col("Date"), "yyyyMMdd")) \\
    .withColumnRenamed("Name", "Period") \\
    .sort('Date')
\`\`\`

**8. Error Handling and Control Flow:**

**Multi-Table Generation from Single Source:**
When generating multiple related tables (e.g., TrialBalance, JournalEntryHeader, JournalEntryLineItem):
BEFORE:
\`\`\`python
# Generate TrialBalance
tb_df = generate_pbc_trialbalance_table(pbc_df)
_utils_delta_crud.create_at_lakehouse(data=tb_df, table_name="TrialBalance", lakehouse_name=_LAKEHOUSE_NAME)

# Generate JournalEntryHeader
jeheader_df = generate_pbc_journalentryheader(pbc_df)
_utils_delta_crud.create_at_lakehouse(data=jeheader_df, table_name="JournalEntryHeader", lakehouse_name=_LAKEHOUSE_NAME)

# Generate JournalEntryLineItem
jeli_df = generate_pbc_journalentrylineitem(pbc_df)
_utils_delta_crud.create_at_lakehouse(data=jeli_df, table_name="JournalEntryLineItem", lakehouse_name=_LAKEHOUSE_NAME)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: input-table nodes - Source data
pbc_df = spark.table("pbc_source_data")

# COMPATIBLE: sql-query node - Generate TrialBalance
pbc_df.createOrReplaceTempView("pbc_source")
tb_df = spark.sql("""
    SELECT 
        EntityDimensionId,
        AccountDimensionId,
        PeriodDimensionId,
        Amount,
        COALESCE(LAG(Amount, 1) OVER (
            PARTITION BY EntityDimensionId, AccountDimensionId 
            ORDER BY PeriodDimensionId
        ), 0) as BeginningBalance
    FROM pbc_source
""")

# COMPATIBLE: output-table node - Write TrialBalance
tb_df.write.mode("overwrite").saveAsTable("TrialBalance")

# COMPATIBLE: data-transform node - Generate JournalEntryHeader
jeheader_df = pbc_df.withColumn('Name', concat(lit('CB'), col('PeriodDimensionId'))) \\
    .withColumn('Description', concat(lit('Client Balances - '), col('PeriodDimensionId'))) \\
    .select('Name', 'Description').distinct()

# COMPATIBLE: output-table node - Write JournalEntryHeader  
jeheader_df.write.mode("overwrite").saveAsTable("JournalEntryHeader")

# COMPATIBLE: data-transform node - Generate JournalEntryLineItem
jeli_df = pbc_df.withColumn('JournalEntryHeaderVersionId', concat(lit('CB'), col('PeriodDimensionId'))) \\
    .filter((col('Amount') > 0.01) | (col('Amount') < -0.01))

# COMPATIBLE: output-table node - Write JournalEntryLineItem
jeli_df.write.mode("overwrite").saveAsTable("JournalEntryLineItem")
\`\`\`

**Table Versioning with Extract ID:**
BEFORE:
\`\`\`python
table_name_format = get_table_format(dimension_name, extract_id)  # Returns "SPINDLE_PBC_AccountDimensions_0003"
_utils_delta_crud.create_at_lakehouse(data=df, table_name=table_name_format, lakehouse_name=_LAKEHOUSE_NAME)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: output-table node - Write with versioned name
# Note: For visual flow, version can be in table name
extract_id = "3"
table_version = f"AccountDimensions_v{extract_id.zfill(4)}"
df.write.mode("overwrite").saveAsTable(table_version)
\`\`\`

**Multiple Outputs from Same Source:**
When one dataframe is written to multiple outputs:
\`\`\`python
# COMPATIBLE: output-table node - Write IS Closeout
is_closeout.write.mode("overwrite").saveAsTable("ISCloseout")

# COMPATIBLE: output-table node - Write BS Closeout
bs_closeout.write.mode("overwrite").saveAsTable("BSCloseout")

# COMPATIBLE: output-table node - Write Combined
combined.write.mode("overwrite").saveAsTable("AllCloseout")
\`\`\`

**Conditional Execution Based on Data Checks:**
Preserve conditional logic when it's used for optimization or business rules:
BEFORE:
\`\`\`python
ec_check_is = ec_check.filter(F.col('NeedsCloseout').isin("IS","Both")).select('PeriodDimensionId','EntityDimensionId','CurrencyLayerDimensionId')
ec_check_is_count = ec_check_is.count()

if ec_check_is_count == 0:
    description = {"details": "All IS records are balanced. IS Earnings Closeout will be skipped."}
else:
    # Perform IS closeout processing
    df_je_items_iscls_accounts = df_je_is.filter(...)
    df_agg_earning_clouseout_incm_stmt = df_je_items_iscls_accounts.groupBy(...).sum("Amount")
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-filter node - Check if processing needed
needs_closeout_is = ec_check.filter(col('NeedsCloseout').isin("IS","Both"))

# COMPATIBLE: Keep conditional logic for optimization
if needs_closeout_is.count() > 0:
    # COMPATIBLE: data-transform node - Perform IS closeout
    je_items_iscls = je_is_filtered.filter(...)
    is_closeout = je_items_iscls.groupBy(...).agg(sum("Amount"))
else:
    print("Skipping IS closeout - all records balanced")
\`\`\`

**Data Merging Before Overwrite:**
When new records need to be combined with existing data:
BEFORE:
\`\`\`python
df_je_clean = df_je_not_filtered.filter(~((F.col("SysGenerated") == "Y") & (F.col("SysProcess") == "IS Close")))
if "parent_EtlGuid" in df_je_clean.columns:
    df_final_earning_closeout = df_final_earning_closeout.withColumn("parent_EtlGuid", F.lit(None).cast('string'))
df_final_earning_closeout = df_final_earning_closeout.unionByName(df_je_clean, allowMissingColumns=True)
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-filter node - Remove previous closeout entries
je_existing = je_lines.filter(~((col("SysGenerated") == "Y") & (col("SysProcess") == "IS Close")))

# COMPATIBLE: data-merge node - Combine new closeout with existing data
final_closeout = new_closeout_entries.union(je_existing)
\`\`\`

**Type Normalization Loops:**
BEFORE:
\`\`\`python
for current_col, dtype in dict(df_final_earning_closeout.dtypes).items():
    if 'decimal' in dtype or 'double' in dtype:
        df_final_earning_closeout = df_final_earning_closeout.withColumn(current_col, F.col(current_col).cast('decimal(24,8)'))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-transform node - Normalize decimal types
# Manually cast known decimal columns
final_closeout = final_closeout.select(
    col("Amount").cast(DecimalType(24, 8)),
    col("ReportingCurrencyOverrideAmount").cast(DecimalType(24, 8)),
    col("ExchangeRateApplied").cast(DecimalType(24, 8)),
    col("*")  # Keep other columns as-is
)
\`\`\`

**Conditional Column Addition:**
BEFORE:
\`\`\`python
if "parent_EtlGuid" in df_je_clean.columns:
    df_final_earning_closeout = df_final_earning_closeout.withColumn("parent_EtlGuid", F.lit(None).cast('string'))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-transform node - Add column if needed
# Check if column exists in source, add with null if missing for union compatibility
if "parent_EtlGuid" in je_clean.columns:
    final_closeout = final_closeout.withColumn("parent_EtlGuid", lit(None).cast(StringType()))
\`\`\`

**GroupBy with .sum() shorthand:**
BEFORE:
\`\`\`python
df_agg_earning_closeout = df_je_items.groupBy(_CORE_AGG_COLUMNS + ['JournalEntryHeaderId']).sum("Amount").withColumns({
    'AccountDimensionId': F.lit(acc_dim_id_ISCLS),
    'Amount': F.col("sum(Amount)") * -1
})
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - GroupBy aggregation
df_je_items.createOrReplaceTempView("je_items_temp")
df_agg_earning_closeout = spark.sql("""
    SELECT 
        JournalEntryHeaderVersionId,
        ScenarioDimensionId,
        PeriodDimensionId,
        EntityDimensionId,
        CurrencyLayerDimensionId,
        JournalEntryHeaderId,
        SUM(Amount) * -1 as Amount
    FROM je_items_temp
    GROUP BY JournalEntryHeaderVersionId, ScenarioDimensionId, PeriodDimensionId, 
             EntityDimensionId, CurrencyLayerDimensionId, JournalEntryHeaderId
""")

# COMPATIBLE: data-transform node - Add account dimension
df_agg_earning_closeout = df_agg_earning_closeout.withColumn('AccountDimensionId', lit(acc_dim_id_ISCLS))
\`\`\`

**Balance Detection & Validation:**
When complex business rules determine processing logic:
BEFORE:
\`\`\`python
ec_check = df_je_is_agg.join(df_je_bs_agg, ...).join(df_je_agg, ...).join(df_tb_agg, ...)\\
    .withColumn('details', \\
        when((F.abs(F.col('Amount_je_bs')) <= _THRESHOLD) & (F.abs(F.col('Amount_je_is')) <= _THRESHOLD), "Case 1: Both balanced")\\
        .when((F.abs(F.col('Amount_je_bs')) > _THRESHOLD) & (F.abs(F.col('Amount_je_is')) <= _THRESHOLD), "Case 2: BS out of balance")\\
        # ... 10 more scenarios
    )\\
    .withColumn('NeedsCloseout', \\
        when(F.col("details").isin(message3, message4), 'Both')\\
        .when(F.col("details")==message2, 'BS')\\
        .when(F.col("details").isin(message5, message10), 'IS')\\
        .otherwise("Skip")
    )
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: sql-query node - Multiple outer joins with complex business logic
df_je_is_agg.createOrReplaceTempView("je_is_agg")
df_je_bs_agg.createOrReplaceTempView("je_bs_agg")
df_je_agg.createOrReplaceTempView("je_agg")
df_tb_agg.createOrReplaceTempView("tb_agg")

ec_check = spark.sql("""
    SELECT 
        COALESCE(is_agg.PeriodDimensionId, bs_agg.PeriodDimensionId, je_agg.PeriodDimensionId) as PeriodDimensionId,
        COALESCE(is_agg.EntityDimensionId, bs_agg.EntityDimensionId, je_agg.EntityDimensionId) as EntityDimensionId,
        COALESCE(is_agg.CurrencyLayerDimensionId, bs_agg.CurrencyLayerDimensionId, je_agg.CurrencyLayerDimensionId) as CurrencyLayerDimensionId,
        CASE 
            WHEN bs_agg.Amount_je_bs IS NULL AND ABS(is_agg.Amount_je_is) <= 0.01 THEN 'Skip - No BS data, IS balanced'
            WHEN bs_agg.Amount_je_bs IS NULL AND ABS(is_agg.Amount_je_is) > 0.01 THEN 'IS - No BS data, IS out of balance'
            WHEN ABS(bs_agg.Amount_je_bs) <= 0.01 AND is_agg.Amount_je_is IS NULL THEN 'Skip - BS balanced, No IS data'
            WHEN ABS(bs_agg.Amount_je_bs) > 0.01 AND is_agg.Amount_je_is IS NULL THEN 'Cannot process - BS out, No IS data'
            WHEN ABS(bs_agg.Amount_je_bs) <= 0.01 AND ABS(is_agg.Amount_je_is) <= 0.01 THEN 'Skip - Both balanced'
            WHEN ABS(bs_agg.Amount_je_bs) > 0.01 AND ABS(is_agg.Amount_je_is) <= 0.01 THEN 'BS'
            WHEN ABS(bs_agg.Amount_je_bs) > 0.01 AND ABS(is_agg.Amount_je_is) > 0.01 THEN 'Both'
            WHEN ABS(bs_agg.Amount_je_bs) <= 0.01 AND ABS(is_agg.Amount_je_is) > 0.01 THEN 'IS'
            ELSE 'Skip'
        END as NeedsCloseout
    FROM je_is_agg is_agg
    FULL OUTER JOIN je_bs_agg bs_agg 
        ON is_agg.PeriodDimensionId = bs_agg.PeriodDimensionId 
        AND is_agg.EntityDimensionId = bs_agg.EntityDimensionId
    FULL OUTER JOIN je_agg je_agg 
        ON COALESCE(is_agg.PeriodDimensionId, bs_agg.PeriodDimensionId) = je_agg.PeriodDimensionId
    FULL OUTER JOIN tb_agg tb_agg 
        ON COALESCE(is_agg.PeriodDimensionId, bs_agg.PeriodDimensionId) = tb_agg.PeriodDimensionId
""")
\`\`\`

**Conditional Column Addition:**
BEFORE:\`\`\`python
if "parent_EtlGuid" in df_je_clean.columns:
    df_final_earning_closeout = df_final_earning_closeout.withColumn("parent_EtlGuid", F.lit(None).cast('string'))
\`\`\`

AFTER:
\`\`\`python
# COMPATIBLE: data-transform node - Add column if needed for union compatibility
if "parent_EtlGuid" in je_clean.columns:
    final_closeout = final_closeout.withColumn("parent_EtlGuid", lit(None).cast(StringType()))
\`\`\`

**Try-Except Blocks:**
- Remove try-except blocks that only contain \`job_log()\`, email notifications, or \`_utils_delta_log\`
- Keep core logic from inside the try block
- Remove all error handling unless it's critical for data quality

**Complex Multi-Step Operations:**
When the Fabric code has:
\`\`\`python
try:
    df = _utils_delta_crud.read_delta_table_from_lakehouse(...)
    df = df.select(...).withColumn(...)
    df = df.groupBy(...).agg(...)
    result_dict.update({"status":"SUCCESS"})
    job_log(...)
except Exception as e:
    result_dict.update({"status":"FAILURE"})
    job_log(...)
    raise e
\`\`\`

Convert to:
\`\`\`python
# COMPATIBLE: input-table nodes
df = spark.table("source_data")

# COMPATIBLE: data-transform node
df = df.select(...).withColumn(...)

# COMPATIBLE: sql-query node
df.createOrReplaceTempView("temp")
df = spark.sql("SELECT ..., SUM(...) FROM temp GROUP BY ...")
\`\`\`

**9. Important Notes:**

- **Preserve Business Logic**: Don't change the actual data transformations
- **Use SQL When Complex**: Window functions, aggregations, joins → SQL queries
- **Keep It Simple**: DataFrame operations for basic transforms (select, filter, cast)
- **Self-Contained**: No external dependencies except standard PySpark
- **Maintain Order**: Keep the logical flow of operations intact
- **Database Tables**: Use spark.table() for input and saveAsTable() for output
- **Variable Names**: Keep original variable names from Fabric notebook${preserveComments ? '\n- **Preserve Comments**: Keep business logic comments that explain what the code does' : ''}${includeSparkInit ? '\n- **Spark Init**: Include basic Spark session initialization at the top' : ''}

**EXAMPLE CONVERSION:**

**INPUT (Fabric Notebook):**
\`\`\`python
# METADATA ********************
# META { "language": "python" }

# CELL ********************
df = _utils_delta_crud.read_delta_table_from_lakehouse(
    lakehouse_name=_LAKEHOUSE_NAME, 
    table_name="Sales"
)

df = df.groupBy('Region', 'Product') \\
    .agg(F.sum('Revenue').alias('TotalRevenue'))

_utils_delta_crud.create_at_lakehouse(
    data=df, 
    table_name="SalesSummary"
)
\`\`\`

**OUTPUT (Visual Flow):**
\`\`\`python
${includeSparkInit ? `from pyspark.sql import SparkSession
from pyspark.sql import functions as F

spark = SparkSession.builder.appName("ConvertedFlow").getOrCreate()

` : ''}\
# COMPATIBLE: input-table nodes
sales_df = spark.table("Sales")

# COMPATIBLE: sql-query node - Aggregation
sales_df.createOrReplaceTempView("sales_temp")
summary_df = spark.sql("""
    SELECT 
        Region,
        Product,
        SUM(Revenue) as TotalRevenue
    FROM sales_temp
    GROUP BY Region, Product
""")

# COMPATIBLE: output-table node
summary_df.write.mode("overwrite").saveAsTable("SalesSummary")
\`\`\`

**FABRIC NOTEBOOK CODE TO CONVERT:**

\`\`\`python
${fabricNotebookCode}
\`\`\`

**YOUR TASK:**
Convert the Fabric notebook code above following ALL the rules. Output ONLY the converted Python code with node-type annotations. Do NOT include any explanations, markdown formatting, or additional text outside the code.`;
}

module.exports = {
    buildFabricConversionPrompt
};
