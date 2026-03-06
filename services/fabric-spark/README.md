# Microsoft Fabric Spark Services Deployment

## Overview

This directory contains Azure services for running PySpark jobs on Microsoft Fabric, providing a parallel implementation to the AWS Glue stack while maintaining code consistency.

## Architecture

```
Node.js Backend
    ↓
Azure Function (Trigger) → Microsoft Fabric Spark Notebook → ADLS Gen2/OneLake
    ↓                              ↓
Azure Function (Status)    ←   status.json
```

## Services

### 1. Fabric Spark Notebook
- **Location**: `fabric-spark/src/fabric/spark_sql_notebook.py`
- **Runtime**: Fabric Spark 3.4+
- **Purpose**: Executes PySpark workflow (equivalent to AWS Glue job)
- **Storage**: ADLS Gen2/OneLake only

### 2. Fabric Trigger Function
- **Location**: `fabric-spark-trigger/src/function/`
- **Runtime**: Python 3.11
- **Purpose**: Triggers Fabric notebook execution
- **Equivalent**: AWS `glue-TriggerFunction`

### 3. Fabric Status Checker Function
- **Location**: `fabric-spark-status-checker/src/function/`
- **Runtime**: Python 3.11
- **Purpose**: Checks job status and reads outputs
- **Equivalent**: AWS `lambda-spark-StatusCheckerFunction`

## Prerequisites

- Azure subscription
- Microsoft Fabric workspace with Spark capacity
- Azure Storage Account (ADLS Gen2)
- Azure Functions Core Tools v4+
- Python 3.11+
- Azure CLI

## Environment Variables

### Required for All Services
```bash
# Fabric Configuration
FABRIC_WORKSPACE_ID=<your-fabric-workspace-id>
FABRIC_NOTEBOOK_ID=<your-fabric-notebook-item-id>

# Azure Authentication
AZURE_TENANT_ID=<your-tenant-id>
AZURE_CLIENT_ID=<your-client-id>
AZURE_CLIENT_SECRET=<your-client-secret>

# ADLS Storage (Fabric uses ADLS/OneLake only)
AZURE_STORAGE_ACCOUNT_NAME=<your-storage-account>
EXEC_FABRIC_CONTAINER_NAME=<container-name>  # or use EXEC_PYSPARK_ADLS_CONTAINER_NAME
EXEC_FABRIC_PREFIX_OP_DATA=<prefix-path>     # or use EXEC_PYSPARK_ADLS_PREFIX_OP_DATA
```

### Optional
```bash
EXEC_FABRIC_PREFIX_INPUT_DATA=<input-data-prefix>
EXEC_MAX_RECORDS=<max-records-per-node>
```

## Deployment Steps

### Step 1: Deploy Fabric Spark Notebook

1. Open your Microsoft Fabric workspace
2. Create a new Notebook (Spark)
3. Copy contents from `fabric-spark/src/fabric/spark_sql_notebook.py`
4. Save as "fabric-spark-sql-processor"
5. Note the Notebook Item ID from the URL

### Step 2: Deploy Azure Functions

#### Using Azure CLI:

```bash
# Navigate to services directory
cd services

# Create Function Apps
az functionapp create \
  --resource-group <your-rg> \
  --consumption-plan-type EP1 \
  --runtime python \
  --runtime-version 3.11 \
  --functions-version 4 \
  --name fabric-trigger-function \
  --storage-account <your-storage>

az functionapp create \
  --resource-group <your-rg> \
  --consumption-plan-type EP1 \
  --runtime python \
  --runtime-version 3.11 \
  --functions-version 4 \
  --name fabric-status-checker-function \
  --storage-account <your-storage>

# Deploy Trigger Function
cd fabric-spark-trigger/src/function
func azure functionapp publish fabric-trigger-function

# Deploy Status Checker Function
cd ../../fabric-spark-status-checker/src/function
func azure functionapp publish fabric-status-checker-function
```

#### Using VS Code Azure Functions Extension:

1. Install "Azure Functions" extension
2. Right-click on `function_app.py` → Deploy to Function App
3. Follow prompts to select/create Function App
4. Repeat for both trigger and status checker

### Step 3: Configure Environment Variables

```bash
# Set environment variables for Trigger Function
az functionapp config appsettings set \
  --name fabric-trigger-function \
  --resource-group <your-rg> \
  --settings \
  FABRIC_WORKSPACE_ID=<workspace-id> \
  FABRIC_NOTEBOOK_ID=<notebook-id> \
  AZURE_TENANT_ID=<tenant-id> \
  AZURE_CLIENT_ID=<client-id> \
  AZURE_CLIENT_SECRET=<client-secret>

# Set environment variables for Status Checker Function
az functionapp config appsettings set \
  --name fabric-status-checker-function \
  --resource-group <your-rg> \
  --settings \
  FABRIC_WORKSPACE_ID=<workspace-id> \
  AZURE_STORAGE_ACCOUNT_NAME=<storage-account> \
  AZURE_TENANT_ID=<tenant-id> \
  AZURE_CLIENT_ID=<client-id> \
  AZURE_CLIENT_SECRET=<client-secret>
```

### Step 4: Update Node.js Backend Configuration

Add to your backend `.env` file:

```bash
# Fabric Configuration
FABRIC_TRIGGER_FUNCTION_URL=https://fabric-trigger-function.azurewebsites.net/api/TriggerFunction
FABRIC_STATUS_CHECKER_FUNCTION_URL=https://fabric-status-checker-function.azurewebsites.net/api/StatusCheckerFunction
FABRIC_WORKSPACE_ID=<workspace-id>
FABRIC_NOTEBOOK_ID=<notebook-id>

# Storage Configuration (ADLS only for Fabric)
STORAGE_PROVIDER=AZURE
AZURE_STORAGE_ACCOUNT_NAME=<storage-account>
EXEC_FABRIC_CONTAINER_NAME=spark-data
EXEC_FABRIC_PREFIX_OP_DATA=fabric-workflows
```

## Testing

### Test Trigger Function

```bash
curl -X POST https://fabric-trigger-function.azurewebsites.net/api/TriggerFunction \
  -H "Content-Type: application/json" \
  -d '{
    "batchID": 1234567890,
    "storagePath": "abfss://spark-data@myaccount.dfs.core.windows.net/fabric-workflows",
    "outputPath": "project1/v1/dataflow1",
    "payload": "abfss://spark-data@myaccount.dfs.core.windows.net/fabric-workflows/project1/v1/dataflow1/1234567890/nodes.json",
    "environmentVariablePath": "abfss://spark-data@myaccount.dfs.core.windows.net/fabric-workflows/project1/v1/dataflow1/1234567890/envVars.json"
  }'
```

### Test Status Checker Function

```bash
curl -X POST https://fabric-status-checker-function.azurewebsites.net/api/StatusCheckerFunction \
  -H "Content-Type: application/json" \
  -d '{
    "jobRunId": "<job-run-id-from-trigger>",
    "storagePath": "abfss://spark-data@myaccount.dfs.core.windows.net/fabric-workflows",
    "outputPath": "project1/v1/dataflow1",
    "batchID": 1234567890,
    "execType": "fabric"
  }'
```

## Comparison: AWS vs Azure Fabric

| Component | AWS | Azure Fabric |
|-----------|-----|--------------|
| **Trigger** | Lambda (glue-TriggerFunction) | Azure Function (fabric-TriggerFunction) |
| **Executor** | AWS Glue Job | Fabric Spark Notebook |
| **Status** | Lambda (lambda-spark-StatusChecker) | Azure Function (fabric-spark-StatusChecker) |
| **Storage** | S3 | ADLS Gen2/OneLake |
| **Catalog** | Glue Data Catalog | Fabric Lakehouse |
| **API** | boto3 (Glue, S3) | Fabric REST API + Azure SDK |

## Code Consistency

Both implementations share:
- ✅ Same node processing logic (`process_node_*` functions)
- ✅ Same workflow orchestration pattern
- ✅ Same status tracking (status.json)
- ✅ Same error handling
- ✅ Same environment variable replacement
- ✅ Compatible Node.js interface API

## Troubleshooting

### Function fails to authenticate
- Verify service principal has "Fabric.ReadWrite.All" permissions
- Check AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET are correct

### Notebook not found
- Verify FABRIC_WORKSPACE_ID and FABRIC_NOTEBOOK_ID are correct
- Check notebook is in specified workspace

### Storage access denied
- Verify service principal has "Storage Blob Data Contributor" role on storage account
- Check AZURE_STORAGE_ACCOUNT_NAME is correct

### Job runs but no status file
- Check notebook completed successfully in Fabric workspace
- Verify ADLS paths are correct (use `abfss://` format)
- Check Fabric Spark notebook has Azure SDK dependencies

## Cost Comparison

**AWS Glue**: ~$0.44/DPU-hour × 8 DPU × 2 hours = $7.04 per run

**Fabric** (F64 SKU): $0.36/hour × 2 hours = $0.72 per run

**Savings**: ~90% lower cost with Fabric!

## Next Steps

1. Test with sample workflow
2. Monitor Fabric workspace for job execution
3. Check ADLS for output files and status.json
4. Integrate with your Node.js backend using `Azure_Fabric_Interface_PySparkService.js`

## Support

For issues, check:
- Fabric workspace activity logs
- Azure Function logs (Application Insights)
- ADLS container for status.json error messages
