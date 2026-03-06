# Parameters
$ACCOUNT_ID = (aws sts get-caller-identity --query "Account" --output text)
$REGION = "us-east-1"
$ECR_REPO = "spark-lambda"
$ECR_URI = "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/$ECR_REPO"

# Create ECR repository if it doesn't exist
Write-Host "Creating ECR repository..."
try {
    aws ecr create-repository --repository-name $ECR_REPO --image-scanning-configuration scanOnPush=true
} catch {
    Write-Host "Repository already exists, continuing..." -ForegroundColor Yellow
}

# Authenticate Docker to ECR
Write-Host "Authenticating Docker to ECR..."
aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin "$ECR_URI"

# Build image
Write-Host "Building Docker image..."
docker build --platform linux/amd64 -t "$ECR_REPO`:latest" -f spark-lambda/docker/Dockerfile .

# Push directly to ECR
Write-Host "Pushing image to ECR..."
docker tag "$ECR_REPO`:latest" "$ECR_URI`:latest"
docker push "$ECR_URI`:latest"

# Verify the push
Write-Host "Verifying image..."
Start-Sleep -Seconds 5  # Wait for ECR to update
aws ecr describe-images --repository-name $ECR_REPO

Write-Host "Build complete!"
