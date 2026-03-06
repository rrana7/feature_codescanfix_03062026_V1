# cleanup.ps1
$ACCOUNT_ID = (aws sts get-caller-identity --query "Account" --output text)
$REGION = "us-east-1"
$ECR_REPO = "spark-lambda"

# Delete CloudFormation stack if it exists
Write-Host "Deleting CloudFormation stack..."
aws cloudformation delete-stack --stack-name spark-lambda-stack
aws cloudformation wait stack-delete-complete --stack-name spark-lambda-stack

# Delete Trigger function lambda if it exists
aws cloudformation delete-stack --stack-name glue-spark-lambda
aws cloudformation wait stack-delete-complete --stack-name glue-spark-lambda

# Delete status checker lambda if it exists
aws cloudformation delete-stack --stack-name status-checker-lambda
aws cloudformation wait stack-delete-complete --stack-name status-checker-lambda

# Delete Glue Jobs if it exists
aws cloudformation delete-stack --stack-name glue-spark-sql
aws cloudformation wait stack-delete-complete --stack-name glue-spark-sql

# Delete ECR repository
Write-Host "Deleting ECR repository..."
aws ecr delete-repository --repository-name $ECR_REPO --force

#Cleanup of docker images
Write-Host "Deleting Docker images..."
docker image prune -a -f

Write-Host "Cleanup complete!"
