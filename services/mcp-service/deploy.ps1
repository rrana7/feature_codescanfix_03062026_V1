# MCP Service Deployment Script
# Creates the ECR repository, Cloud Map namespace, and standalone ECS service
# Automatically pulls infrastructure values from the main application stack

# Parameters
$STACK_NAME = "mcp-service-stack"
$REGION = "us-east-1"
$ECR_REPO_NAME = "mcp-service"
$MAIN_STACK_NAME = "kpmg-low-code"
$NAMESPACE = "blaze"

# Change to the mcp-service directory
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $scriptPath

try {
    # Step 1: Look up infrastructure values from the main stack
    Write-Host "Looking up infrastructure from main stack: $MAIN_STACK_NAME..." -ForegroundColor Cyan

    $resources = aws cloudformation describe-stack-resources `
        --stack-name $MAIN_STACK_NAME `
        --region $REGION `
        --output json | ConvertFrom-Json

    if ($LASTEXITCODE -ne 0) {
        Write-Host "Failed to read main stack '$MAIN_STACK_NAME'. Is it deployed?" -ForegroundColor Red
        exit 1
    }

    # Extract resource Physical IDs by Logical ID
    function Get-ResourceId($logicalId) {
        ($resources.StackResources | Where-Object { $_.LogicalResourceId -eq $logicalId }).PhysicalResourceId
    }

    $clusterName = Get-ResourceId "ECSCluster"
    $subnet1 = Get-ResourceId "PublicSubnet1"
    $subnet2 = Get-ResourceId "PublicSubnet2"
    $securityGroup = Get-ResourceId "ECSSecurityGroup"
    $executionRoleName = Get-ResourceId "ECSTaskExecutionRole"
    $taskRoleName = Get-ResourceId "ECSTaskRole"

    # Get full ARNs for IAM roles directly from IAM
    $executionRoleArn = (aws iam get-role --role-name $executionRoleName --query 'Role.Arn' --output text)
    $taskRoleArn = (aws iam get-role --role-name $taskRoleName --query 'Role.Arn' --output text)

    # Get cluster ARN
    $clusterArn = (aws ecs describe-clusters --clusters $clusterName --region $REGION --query 'clusters[0].clusterArn' --output text)

    Write-Host "  Cluster: $clusterArn" -ForegroundColor White
    Write-Host "  Subnet 1: $subnet1" -ForegroundColor White
    Write-Host "  Subnet 2: $subnet2" -ForegroundColor White
    Write-Host "  Security Group: $securityGroup" -ForegroundColor White
    Write-Host "  Execution Role: $executionRoleArn" -ForegroundColor White
    Write-Host "  Task Role: $taskRoleArn" -ForegroundColor White

    # Step 2: Deploy CloudFormation template
    Write-Host "`nDeploying MCP service stack: $STACK_NAME..." -ForegroundColor Cyan

    aws cloudformation deploy `
        --template-file template.yaml `
        --stack-name $STACK_NAME `
        --region $REGION `
        --parameter-overrides `
            ECRRepositoryName=$ECR_REPO_NAME `
            ECSClusterArn=$clusterArn `
            PublicSubnet1=$subnet1 `
            PublicSubnet2=$subnet2 `
            ECSSecurityGroupId=$securityGroup `
            ECSTaskExecutionRoleArn=$executionRoleArn `
            ECSTaskRoleArn=$taskRoleArn `
            ServiceConnectNamespace=$NAMESPACE `
        --no-fail-on-empty-changeset

    if ($LASTEXITCODE -eq 0) {
        Write-Host "`nDeployment completed successfully!" -ForegroundColor Green

        # Get stack outputs
        $ecrUri = aws cloudformation describe-stacks `
            --stack-name $STACK_NAME `
            --region $REGION `
            --query 'Stacks[0].Outputs[?OutputKey==`ECRRepositoryUri`].OutputValue' `
            --output text

        Write-Host "`n=== ECR Repository ===" -ForegroundColor Green
        Write-Host "URI: $ecrUri" -ForegroundColor White

        Write-Host "`n=== Next Steps ===" -ForegroundColor Yellow
        Write-Host "1. Build and push Docker image:" -ForegroundColor White
        Write-Host "   .\build.ps1" -ForegroundColor Cyan
        Write-Host "`n2. Set desired count to 1 to start the service:" -ForegroundColor White
        Write-Host "   aws ecs update-service --cluster $clusterName --service mcp-service --desired-count 1" -ForegroundColor Cyan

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
