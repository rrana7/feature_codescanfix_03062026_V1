# Cleanup script for Ollama service

# Parameters
$STACK_NAME = "ollama-service-stack"
$REGION = "us-east-1"

Write-Host "=== Ollama Service Cleanup ===" -ForegroundColor Yellow
Write-Host "This will delete the Ollama service CloudFormation stack`n" -ForegroundColor White

# Confirm deletion
$confirmation = Read-Host "Are you sure you want to delete the stack '$STACK_NAME'? (yes/no)"
if ($confirmation -ne "yes") {
    Write-Host "Cleanup cancelled." -ForegroundColor Yellow
    exit 0
}

Write-Host "`nDeleting CloudFormation stack..." -ForegroundColor Cyan
aws cloudformation delete-stack --stack-name $STACK_NAME --region $REGION

if ($LASTEXITCODE -eq 0) {
    Write-Host "Stack deletion initiated" -ForegroundColor Green
    Write-Host "`nWaiting for stack deletion to complete..." -ForegroundColor Cyan
    aws cloudformation wait stack-delete-complete --stack-name $STACK_NAME --region $REGION
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Stack deleted successfully!" -ForegroundColor Green
    } else {
        Write-Host "Stack deletion failed or timed out" -ForegroundColor Red
        Write-Host "Check the CloudFormation console for details" -ForegroundColor Yellow
    }
} else {
    Write-Host "Failed to initiate stack deletion" -ForegroundColor Red
    exit 1
}
