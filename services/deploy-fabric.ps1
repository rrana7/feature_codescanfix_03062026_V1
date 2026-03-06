# PowerShell deployment script for Fabric Spark services
# Run from services directory

param(
    [Parameter(Mandatory=$true)]
    [string]$ResourceGroup,
    
    [Parameter(Mandatory=$true)]
    [string]$StorageAccount,
    
    [Parameter(Mandatory=$true)]
    [string]$FabricWorkspaceId,
    
    [Parameter(Mandatory=$true)]
    [string]$FabricNotebookId,
    
    [Parameter(Mandatory=$false)]
    [string]$Location = "eastus",
    
    [Parameter(Mandatory=$false)]
    [string]$TriggerFunctionName = "fabric-trigger-function",
    
    [Parameter(Mandatory=$false)]
    [string]$StatusFunctionName = "fabric-status-checker-function"
)

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  Fabric Spark Services Deployment" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Azure CLI is installed
Write-Host "Checking Azure CLI..." -ForegroundColor Yellow
$azVersion = az version --query '."azure-cli"' -o tsv 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Azure CLI not found. Please install from https://docs.microsoft.com/cli/azure/install-azure-cli" -ForegroundColor Red
    exit 1
}
Write-Host "✓ Azure CLI version: $azVersion" -ForegroundColor Green

# Check if logged in to Azure
Write-Host "Checking Azure login..." -ForegroundColor Yellow
$account = az account show 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Not logged in to Azure. Run 'az login'" -ForegroundColor Red
    exit 1
}
Write-Host "✓ Logged in to Azure" -ForegroundColor Green

# Check if Azure Functions Core Tools is installed
Write-Host "Checking Azure Functions Core Tools..." -ForegroundColor Yellow
$funcVersion = func --version 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "WARNING: Azure Functions Core Tools not found. Install from https://docs.microsoft.com/azure/azure-functions/functions-run-local" -ForegroundColor Yellow
    Write-Host "Skipping local function deployment. You can deploy manually later." -ForegroundColor Yellow
    $skipFunctionDeploy = $true
} else {
    Write-Host "✓ Azure Functions Core Tools version: $funcVersion" -ForegroundColor Green
    $skipFunctionDeploy = $false
}

Write-Host ""
Write-Host "Deployment Configuration:" -ForegroundColor Cyan
Write-Host "  Resource Group: $ResourceGroup" -ForegroundColor White
Write-Host "  Location: $Location" -ForegroundColor White
Write-Host "  Storage Account: $StorageAccount" -ForegroundColor White
Write-Host "  Fabric Workspace ID: $FabricWorkspaceId" -ForegroundColor White
Write-Host "  Fabric Notebook ID: $FabricNotebookId" -ForegroundColor White
Write-Host ""

# Create resource group if it doesn't exist
Write-Host "Checking resource group..." -ForegroundColor Yellow
$rgExists = az group exists --name $ResourceGroup
if ($rgExists -eq "false") {
    Write-Host "Creating resource group $ResourceGroup..." -ForegroundColor Yellow
    az group create --name $ResourceGroup --location $Location
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Failed to create resource group" -ForegroundColor Red
        exit 1
    }
    Write-Host "✓ Resource group created" -ForegroundColor Green
} else {
    Write-Host "✓ Resource group exists" -ForegroundColor Green
}

# Create Trigger Function App
Write-Host ""
Write-Host "Creating Trigger Function App..." -ForegroundColor Yellow
az functionapp create `
    --resource-group $ResourceGroup `
    --consumption-plan-type EP1 `
    --runtime python `
    --runtime-version 3.11 `
    --functions-version 4 `
    --name $TriggerFunctionName `
    --storage-account $StorageAccount `
    --os-type Linux

if ($LASTEXITCODE -ne 0) {
    Write-Host "WARNING: Failed to create Trigger Function App (may already exist)" -ForegroundColor Yellow
} else {
    Write-Host "✓ Trigger Function App created" -ForegroundColor Green
}

# Create Status Checker Function App
Write-Host ""
Write-Host "Creating Status Checker Function App..." -ForegroundColor Yellow
az functionapp create `
    --resource-group $ResourceGroup `
    --consumption-plan-type EP1 `
    --runtime python `
    --runtime-version 3.11 `
    --functions-version 4 `
    --name $StatusFunctionName `
    --storage-account $StorageAccount `
    --os-type Linux

if ($LASTEXITCODE -ne 0) {
    Write-Host "WARNING: Failed to create Status Checker Function App (may already exist)" -ForegroundColor Yellow
} else {
    Write-Host "✓ Status Checker Function App created" -ForegroundColor Green
}

# Get Azure credentials from current login (for testing - use service principal in production)
Write-Host ""
Write-Host "Getting Azure credentials..." -ForegroundColor Yellow
$subscription = az account show --query id -o tsv
$tenantId = az account show --query tenantId -o tsv
Write-Host "✓ Tenant ID: $tenantId" -ForegroundColor Green

Write-Host ""
Write-Host "IMPORTANT: Set these environment variables in Azure Portal or use service principal:" -ForegroundColor Yellow
Write-Host "  AZURE_TENANT_ID=$tenantId" -ForegroundColor White
Write-Host "  AZURE_CLIENT_ID=<your-service-principal-client-id>" -ForegroundColor White
Write-Host "  AZURE_CLIENT_SECRET=<your-service-principal-client-secret>" -ForegroundColor White

# Configure Trigger Function App settings
Write-Host ""
Write-Host "Configuring Trigger Function App settings..." -ForegroundColor Yellow
az functionapp config appsettings set `
    --name $TriggerFunctionName `
    --resource-group $ResourceGroup `
    --settings `
    FABRIC_WORKSPACE_ID=$FabricWorkspaceId `
    FABRIC_NOTEBOOK_ID=$FabricNotebookId `
    AZURE_TENANT_ID=$tenantId

if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ Trigger Function settings configured" -ForegroundColor Green
}

# Configure Status Checker Function App settings
Write-Host ""
Write-Host "Configuring Status Checker Function App settings..." -ForegroundColor Yellow
az functionapp config appsettings set `
    --name $StatusFunctionName `
    --resource-group $ResourceGroup `
    --settings `
    FABRIC_WORKSPACE_ID=$FabricWorkspaceId `
    AZURE_STORAGE_ACCOUNT_NAME=$StorageAccount `
    AZURE_TENANT_ID=$tenantId

if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ Status Checker Function settings configured" -ForegroundColor Green
}

# Deploy functions (if func CLI is available)
if (-not $skipFunctionDeploy) {
    Write-Host ""
    Write-Host "Deploying Trigger Function..." -ForegroundColor Yellow
    Push-Location
    Set-Location "fabric-spark-trigger/src/function"
    func azure functionapp publish $TriggerFunctionName
    Pop-Location
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✓ Trigger Function deployed" -ForegroundColor Green
    } else {
        Write-Host "WARNING: Trigger Function deployment failed" -ForegroundColor Yellow
    }
    
    Write-Host ""
    Write-Host "Deploying Status Checker Function..." -ForegroundColor Yellow
    Push-Location
    Set-Location "fabric-spark-status-checker/src/function"
    func azure functionapp publish $StatusFunctionName
    Pop-Location
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✓ Status Checker Function deployed" -ForegroundColor Green
    } else {
        Write-Host "WARNING: Status Checker Function deployment failed" -ForegroundColor Yellow
    }
}

# Get Function URLs
Write-Host ""
Write-Host "Getting Function URLs..." -ForegroundColor Yellow
$triggerUrl = az functionapp function show `
    --name $TriggerFunctionName `
    --resource-group $ResourceGroup `
    --function-name TriggerFunction `
    --query invokeUrlTemplate -o tsv 2>$null

$statusUrl = az functionapp function show `
    --name $StatusFunctionName `
    --resource-group $ResourceGroup `
    --function-name StatusCheckerFunction `
    --query invokeUrlTemplate -o tsv 2>$null

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  Deployment Complete!" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Add these to your Node.js backend .env file:" -ForegroundColor Yellow
Write-Host ""
if ($triggerUrl) {
    Write-Host "FABRIC_TRIGGER_FUNCTION_URL=$triggerUrl" -ForegroundColor White
}
if ($statusUrl) {
    Write-Host "FABRIC_STATUS_CHECKER_FUNCTION_URL=$statusUrl" -ForegroundColor White
}
Write-Host "FABRIC_WORKSPACE_ID=$FabricWorkspaceId" -ForegroundColor White
Write-Host "FABRIC_NOTEBOOK_ID=$FabricNotebookId" -ForegroundColor White
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "1. Upload Fabric notebook from fabric-spark/src/fabric/spark_sql_notebook.py" -ForegroundColor White
Write-Host "2. Create service principal and set AZURE_CLIENT_ID/AZURE_CLIENT_SECRET" -ForegroundColor White
Write-Host "3. Grant service principal 'Fabric.ReadWrite.All' permissions" -ForegroundColor White
Write-Host "4. Grant service principal 'Storage Blob Data Contributor' on storage account" -ForegroundColor White
Write-Host "5. Test the deployment using the README examples" -ForegroundColor White
Write-Host ""
