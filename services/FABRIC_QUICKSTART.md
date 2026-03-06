# Azure Fabric Quick Start Guide

## Prerequisites Checklist ✅

- [ ] Azure subscription
- [ ] Microsoft Fabric workspace with Spark capacity enabled
- [ ] Azure Storage Account (ADLS Gen2)
- [ ] Azure CLI installed
- [ ] Azure Functions Core Tools v4+ installed
- [ ] Service Principal with required permissions

## Step-by-Step Deployment

### 1. Create Service Principal

```bash
# Create service principal
az ad sp create-for-rbac --name fabric-spark-sp --years 2

# Output will include:
# - appId (AZURE_CLIENT_ID)
# - password (AZURE_CLIENT_SECRET)
# - tenant (AZURE_TENANT_ID)
```

### 2. Grant Permissions

```bash
# Get your subscription ID
SUBSCRIPTION_ID=$(az account show --query id -o tsv)

# Grant Storage Blob Data Contributor (for ADLS access)
az role assignment create \
    --role "Storage Blob Data Contributor" \
    --assignee <appId-from-step-1> \
    --scope /subscriptions/$SUBSCRIPTION_ID/resourceGroups/<your-rg>/providers/Microsoft.Storage/storageAccounts/<storage-account>

# Grant Fabric permissions (via Azure Portal)
# Navigate to: Fabric Workspace → Settings → Permissions → Add member
# Add service principal with "Contributor" role
```

### 3. Deploy Azure Functions

```powershell
# From services directory
./deploy-fabric.ps1 `
    -ResourceGroup "my-resource-group" `
    -StorageAccount "mystorageaccount" `
    -FabricWorkspaceId "your-fabric-workspace-id" `
    -FabricNotebookId "your-fabric-notebook-id"
```

### 4. Upload Fabric Notebook

1. Open Microsoft Fabric workspace: https://app.fabric.microsoft.com
2. Click **+ New** → **Notebook**
3. Copy code from `services/fabric-spark/src/fabric/spark_sql_notebook.py`
4. Paste into new notebook
5. Save as **"fabric-spark-sql-processor"**
6. Copy the Notebook ID from the URL

### 5. Configure Service Principal Secrets

```bash
# Update Trigger Function
az functionapp config appsettings set \
    --name fabric-trigger-function \
    --resource-group my-resource-group \
    --settings \
    AZURE_CLIENT_ID=<appId> \
    AZURE_CLIENT_SECRET=<password>

# Update Status Checker Function
az functionapp config appsettings set \
    --name fabric-status-checker-function \
    --resource-group my-resource-group \
    --settings \
    AZURE_CLIENT_ID=<appId> \
    AZURE_CLIENT_SECRET=<password>
```

### 6. Update Node.js Backend .env

Add these variables to your backend `.env` file:

```bash
# Fabric Configuration
STORAGE_PROVIDER=AZURE
FABRIC_WORKSPACE_ID=<workspace-id>
FABRIC_NOTEBOOK_ID=<notebook-id>
FABRIC_TRIGGER_FUNCTION_URL=https://fabric-trigger-function.azurewebsites.net/api/TriggerFunction
FABRIC_STATUS_CHECKER_FUNCTION_URL=https://fabric-status-checker-function.azurewebsites.net/api/StatusCheckerFunction

# ADLS Configuration (Fabric requires ADLS, no S3)
AZURE_STORAGE_ACCOUNT_NAME=mystorageaccount
EXEC_FABRIC_CONTAINER_NAME=spark-data
EXEC_FABRIC_PREFIX_OP_DATA=fabric-workflows

# Azure Authentication
AZURE_TENANT_ID=<tenant-id>
AZURE_CLIENT_ID=<client-id>
AZURE_CLIENT_SECRET=<client-secret>
```

### 7. Test the Deployment

```bash
# Test trigger function
curl -X POST https://fabric-trigger-function.azurewebsites.net/api/TriggerFunction \
  -H "Content-Type: application/json" \
  -d '{
    "batchID": 1234567890,
    "storagePath": "abfss://spark-data@mystorageaccount.dfs.core.windows.net/fabric-workflows",
    "outputPath": "test/v1/test-flow",
    "payload": "abfss://spark-data@mystorageaccount.dfs.core.windows.net/fabric-workflows/test/v1/test-flow/1234567890/nodes.json",
    "environmentVariablePath": "abfss://spark-data@mystorageaccount.dfs.core.windows.net/fabric-workflows/test/v1/test-flow/1234567890/envVars.json"
  }'

# Response should include: {"jobRunId": "..."}
```

## Common Issues & Solutions

### Issue: "Failed to authenticate"
**Solution**: Verify service principal credentials are correct:
```bash
az login --service-principal \
    -u <AZURE_CLIENT_ID> \
    -p <AZURE_CLIENT_SECRET> \
    --tenant <AZURE_TENANT_ID>
```

### Issue: "Notebook not found"
**Solution**: 
1. Verify notebook is deployed in the correct workspace
2. Check FABRIC_WORKSPACE_ID and FABRIC_NOTEBOOK_ID are correct
3. Ensure notebook is named exactly as configured

### Issue: "Access denied to storage"
**Solution**: 
1. Verify service principal has "Storage Blob Data Contributor" role
2. Check ADLS container name is correct
3. Ensure storage account allows service principal access

### Issue: "Function returns 500 error"
**Solution**:
1. Check Application Insights logs in Azure Portal
2. Verify all environment variables are set correctly
3. Check function app is running (not stopped)

## Verify Everything Works

### Check 1: Functions are running
```bash
az functionapp list --resource-group my-resource-group --query "[].{name:name, state:state}" -o table
```

### Check 2: Environment variables are set
```bash
az functionapp config appsettings list \
    --name fabric-trigger-function \
    --resource-group my-resource-group \
    --query "[?name=='FABRIC_WORKSPACE_ID' || name=='FABRIC_NOTEBOOK_ID']" -o table
```

### Check 3: Service principal has access
```bash
# Check storage account role assignments
az role assignment list \
    --assignee <AZURE_CLIENT_ID> \
    --scope /subscriptions/<subscription-id>/resourceGroups/<rg>/providers/Microsoft.Storage/storageAccounts/<account> \
    -o table
```

### Check 4: Fabric notebook exists
1. Navigate to Fabric workspace
2. Verify notebook "fabric-spark-sql-processor" is present
3. Run a test cell to ensure Spark is working

## Next Steps

1. ✅ Deploy completed → Test with sample data
2. ✅ Test successful → Integrate with your application
3. ✅ Integration done → Monitor and optimize
4. ✅ Production ready → Switch from AWS Glue (optional)

## Cost Optimization Tips

1. **Use Fabric capacity reservation**: F64 SKU = $0.36/hr (predictable)
2. **Auto-pause notebooks**: Configure idle timeout
3. **Right-size Spark pools**: Start small, scale as needed
4. **Monitor usage**: Use Fabric capacity metrics
5. **Compare costs**: Track AWS vs Fabric spending

## Support Resources

- **Fabric Documentation**: https://learn.microsoft.com/fabric/
- **Azure Functions**: https://learn.microsoft.com/azure/azure-functions/
- **ADLS Gen2**: https://learn.microsoft.com/azure/storage/blobs/data-lake-storage-introduction
- **Spark on Fabric**: https://learn.microsoft.com/fabric/data-engineering/spark-overview

## Rollback Plan

If you need to switch back to AWS:

```bash
# In your .env file
STORAGE_PROVIDER=AWS
# Comment out Fabric variables
# FABRIC_WORKSPACE_ID=...
# FABRIC_NOTEBOOK_ID=...
```

Your application will automatically use the AWS Glue stack!

---

**You're all set! 🎉**

Your platform now supports both AWS Glue and Azure Fabric with the same codebase, using ADLS storage for Fabric. Switch between them with a single environment variable.
