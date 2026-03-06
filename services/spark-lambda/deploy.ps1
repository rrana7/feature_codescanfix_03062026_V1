# Parameters
$STACK_NAME = "spark-lambda-dev-stack"
$REGION = "us-east-1"
$ACCOUNT_ID = (aws sts get-caller-identity --query "Account" --output text)
$ECR_REPO = "spark-lambda-dev"

# Build and deploy
Write-Host "Deploying stack $STACK_NAME..."
sam deploy `
    --template-file template.yaml `
    --stack-name $STACK_NAME `
    --region $REGION `
    --capabilities CAPABILITY_IAM `
    --image-repository "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/$ECR_REPO" `
    --no-confirm-changeset `
    --parameter-overrides ImageRepository=$ECR_REPO

Write-Host "Deployment complete!"
