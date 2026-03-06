# Ollama Service Deployment Script
# This script deploys the Ollama LLM service to ECS Fargate

# Parameters
$STACK_NAME = "ollama-service-stack"
$REGION = "us-east-1"
$VPC_ID = "vpc-051ce14b1a14f9cd3"
$PUBLIC_SUBNET_1 = "subnet-0217df072597f4177"
$PUBLIC_SUBNET_2 = "subnet-0f624530ae5873771"
$ECS_CLUSTER_NAME = "ollama-ecs-cluster"  # Will be created by CloudFormation
$ECR_REPO_NAME = "ollama-service"  # Will be created by CloudFormation
$DESIRED_COUNT = 0  # Start with 0, scale up after image is pushed

# Check if stack exists
Write-Host "Checking if stack exists..." -ForegroundColor Cyan
$stackExists = aws cloudformation describe-stacks --stack-name $STACK_NAME --region $REGION 2>$null

if ($LASTEXITCODE -eq 0) {
    Write-Host "Stack exists. Updating stack..." -ForegroundColor Yellow
    $operation = "update"
} else {
    Write-Host "Stack does not exist. Creating new stack..." -ForegroundColor Green
    $operation = "create"
}

# Deploy SAM/CloudFormation template
Write-Host "`nDeploying Ollama service to ECS Fargate..." -ForegroundColor Cyan
Write-Host "Stack Name: $STACK_NAME" -ForegroundColor White
Write-Host "Region: $REGION" -ForegroundColor White
Write-Host "VPC: $VPC_ID" -ForegroundColor White
Write-Host "Subnets: $PUBLIC_SUBNET_1, $PUBLIC_SUBNET_2" -ForegroundColor White
Write-Host "ECS Cluster: $ECS_CLUSTER_NAME (will be created)" -ForegroundColor White
Write-Host "ECR Repository: $ECR_REPO_NAME (will be created)" -ForegroundColor White
Write-Host "Desired Count: $DESIRED_COUNT`n" -ForegroundColor White

# Change to the ollama-service directory
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $scriptPath

try {
    # Build SAM application (if needed)
    Write-Host "Building SAM application..." -ForegroundColor Cyan
    sam build -t template.yaml

    # Deploy the stack
    Write-Host "`nDeploying CloudFormation stack..." -ForegroundColor Cyan
    sam deploy `
        --template-file template.yaml `
        --stack-name $STACK_NAME `
        --region $REGION `
        --capabilities CAPABILITY_NAMED_IAM `
        --parameter-overrides VpcId=$VPC_ID PublicSubnet1=$PUBLIC_SUBNET_1 PublicSubnet2=$PUBLIC_SUBNET_2 ECSClusterName=$ECS_CLUSTER_NAME ECRRepositoryName=$ECR_REPO_NAME DesiredCount=$DESIRED_COUNT `
        --no-fail-on-empty-changeset `
        --resolve-s3

    if ($LASTEXITCODE -eq 0) {
        Write-Host "`nDeployment completed successfully!" -ForegroundColor Green
        
        # Get stack outputs
        Write-Host "`nRetrieving stack outputs..." -ForegroundColor Cyan
        $outputs = aws cloudformation describe-stacks `
            --stack-name $STACK_NAME `
            --region $REGION `
            --query 'Stacks[0].Outputs' `
            --output json | ConvertFrom-Json

        Write-Host "`n=== Ollama Service Endpoints ===" -ForegroundColor Green
        foreach ($output in $outputs) {
            Write-Host "$($output.OutputKey): $($output.OutputValue)" -ForegroundColor White
        }

        # Get the service URL and ECR URI
        $serviceUrl = ($outputs | Where-Object { $_.OutputKey -eq "OllamaServiceEndpoint" }).OutputValue
        $ecrUri = ($outputs | Where-Object { $_.OutputKey -eq "ECRRepositoryUri" }).OutputValue
        
        Write-Host "`n=== Next Steps ===" -ForegroundColor Yellow
        Write-Host "1. Build and push Docker image:" -ForegroundColor White
        Write-Host "   .\build.ps1" -ForegroundColor Cyan
        Write-Host "`n   (The build script will automatically scale the service to 1 task after pushing the image)" -ForegroundColor Gray
        Write-Host "`n2. After service is running, update your server/.env file:" -ForegroundColor White
        Write-Host "   AI_LLM_MODEL_PROVIDER_BASE_URL=${serviceUrl}" -ForegroundColor Cyan
        Write-Host "`n3. Wait 2-3 minutes for the service to become healthy" -ForegroundColor White
        Write-Host "`n4. Test the service:" -ForegroundColor White
        Write-Host "   curl ${serviceUrl}/api/tags" -ForegroundColor Cyan
        Write-Host "`n5. Verify models are available:" -ForegroundColor White
        Write-Host "   curl ${serviceUrl}/api/tags | jq '.models[].name'" -ForegroundColor Cyan
        
    } else {
        Write-Host "`nDeployment failed!" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "`nError during deployment: $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}

Write-Host "`nDeployment script completed!" -ForegroundColor Green
