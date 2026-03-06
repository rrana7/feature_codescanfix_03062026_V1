# MCP Service Docker Build Script
# Builds the MCP sidecar container image and pushes it to AWS ECR

# Parameters
$STACK_NAME = "mcp-service-stack"
$REGION = "us-east-1"
$TIMESTAMP = Get-Date -Format "yyyyMMdd-HHmmss"

Write-Host "=== MCP Service Docker Build ===" -ForegroundColor Cyan

# Get ECR repository URI from CloudFormation stack
Write-Host "Getting ECR repository URI from CloudFormation stack..." -ForegroundColor Cyan
$ECR_URI = aws cloudformation describe-stacks `
    --stack-name $STACK_NAME `
    --region $REGION `
    --query 'Stacks[0].Outputs[?OutputKey==`ECRRepositoryUri`].OutputValue' `
    --output text

if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($ECR_URI)) {
    Write-Host "Failed to get ECR repository URI from stack!" -ForegroundColor Red
    Write-Host "Make sure you have deployed the stack first by running .\deploy.ps1" -ForegroundColor Yellow
    exit 1
}

$ECR_REPO = $ECR_URI.Split('/')[-1]

Write-Host "ECR Repository: $ECR_URI" -ForegroundColor White
Write-Host "Timestamp: $TIMESTAMP`n" -ForegroundColor White

# Change to the mcp-service directory
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $scriptPath

try {
    # Authenticate Docker to ECR
    Write-Host "Authenticating Docker to ECR..." -ForegroundColor Cyan
    aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin ($ECR_URI -replace '/[^/]*$', '')

    if ($LASTEXITCODE -ne 0) {
        Write-Host "ECR authentication failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "ECR authentication successful`n" -ForegroundColor Green

    # Build Docker image for linux/amd64 platform
    Write-Host "Building Docker image for linux/amd64..." -ForegroundColor Cyan
    docker build --platform linux/amd64 -t "${ECR_REPO}:latest" -t "${ECR_REPO}:${TIMESTAMP}" -f Dockerfile .

    if ($LASTEXITCODE -ne 0) {
        Write-Host "Docker build failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "Docker build successful`n" -ForegroundColor Green

    # Tag images for ECR
    Write-Host "Tagging images for ECR..." -ForegroundColor Cyan
    docker tag "${ECR_REPO}:latest" "${ECR_URI}:latest"
    docker tag "${ECR_REPO}:${TIMESTAMP}" "${ECR_URI}:${TIMESTAMP}"
    Write-Host "Images tagged`n" -ForegroundColor Green

    # Push images to ECR
    Write-Host "Pushing latest image to ECR..." -ForegroundColor Cyan
    docker push "${ECR_URI}:latest"

    if ($LASTEXITCODE -ne 0) {
        Write-Host "Docker push (latest) failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "Latest image pushed`n" -ForegroundColor Green

    Write-Host "Pushing timestamped image to ECR..." -ForegroundColor Cyan
    docker push "${ECR_URI}:${TIMESTAMP}"

    if ($LASTEXITCODE -ne 0) {
        Write-Host "Docker push (timestamped) failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "Timestamped image pushed`n" -ForegroundColor Green

    # Verify the push
    Write-Host "Verifying images in ECR..." -ForegroundColor Cyan
    Start-Sleep -Seconds 3
    $ecrRepoName = $ECR_URI.Split('/')[-1]
    Write-Host "Images in repository:" -ForegroundColor White
    aws ecr list-images --repository-name $ecrRepoName --region $REGION --output table

    Write-Host "`nBuild and push completed successfully!" -ForegroundColor Green
    Write-Host "`n=== Image Details ===" -ForegroundColor Cyan
    Write-Host "Latest: ${ECR_URI}:latest" -ForegroundColor White
    Write-Host "Tagged: ${ECR_URI}:${TIMESTAMP}" -ForegroundColor White

    Write-Host "`n=== Next Steps ===" -ForegroundColor Yellow
    Write-Host "1. Redeploy the main app stack to pick up the new sidecar image" -ForegroundColor White
    Write-Host "2. Or force a new deployment of the existing service:" -ForegroundColor White
    Write-Host "   aws ecs update-service --cluster <cluster-name> --service <service-name> --force-new-deployment --region $REGION" -ForegroundColor Cyan

} catch {
    Write-Host "`nError during build: $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}

Write-Host "`n Build script completed!" -ForegroundColor Green
