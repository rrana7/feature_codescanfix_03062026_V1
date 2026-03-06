# Parameters
$STACK_NAME = "glue-spark-sql"
$S3_BUCKET = "kpmg-low-code"
$GLUE_SCRIPT_PATH = "spark-sql/glue/spark_sql_job.py"

# Upload Glue script to S3
Write-Host "Uploading Glue script to S3..."
aws s3 cp spark-glue/src/glue/loader.py "s3://$S3_BUCKET/$GLUE_SCRIPT_PATH"

aws s3 cp spark-glue/src/glue/spark.zip "s3://$S3_BUCKET/spark-sql/glue/spark.zip"

# Deploy SAM application
Write-Host "Deploying SAM application..."
sam build -t spark-glue/template.yaml
sam deploy `
    --template-file spark-glue/template.yaml `
    --stack-name $STACK_NAME `
    --capabilities CAPABILITY_IAM `
    --parameter-overrides S3BucketName=$S3_BUCKET `
    --no-fail-on-empty-changeset `
    --resolve-s3  # Add this line to automatically handle S3 bucket for deployment
    
# # Parameters
$STACK_NAME_TRIGGER = "glue-spark-lambda"

# Deploy SAM application
Write-Host "Deploying SAM application..."
sam build -t spark-glue-processor-trigger/template.yaml
sam deploy `
    --template-file spark-glue-processor-trigger/template.yaml `
    --stack-name $STACK_NAME_TRIGGER `
    --capabilities CAPABILITY_IAM `
    --parameter-overrides S3BucketName=$S3_BUCKET `
    --no-fail-on-empty-changeset `
    --resolve-s3  # Add this line to automatically handle S3 bucket for deployment


$TRIGGER_FUNCTION = aws cloudformation describe-stacks `
    --stack-name $STACK_NAME_TRIGGER `
    --query 'Stacks[0].Outputs[?OutputKey==`TriggerFunctionName`].OutputValue' `
    --output text

Write-Host "Deployment completed successfully"
Write-Host "Trigger Function $TRIGGER_FUNCTION"

# # Parameters
$STACK_NAME_STATUS_CHECKER = "status-checker-lambda"

# Deploy SAM application
Write-Host "Deploying SAM application..."
sam build -t spark-lambda-status-checker/template.yaml
sam deploy `
    --template-file spark-lambda-status-checker/template.yaml `
    --stack-name $STACK_NAME_STATUS_CHECKER `
    --capabilities CAPABILITY_IAM `
    --parameter-overrides S3BucketName=$S3_BUCKET `
    --no-fail-on-empty-changeset `
    --resolve-s3  # Add this line to automatically handle S3 bucket for deployment


$STATUS_CHECKER_FUNCTION = aws cloudformation describe-stacks `
    --stack-name $STACK_NAME_STATUS_CHECKER `
    --query 'Stacks[0].Outputs[?OutputKey==`StatusCheckerFunctionName`].OutputValue' `
    --output text

Write-Host "Deployment completed successfully"
Write-Host "Status Checker Function $STATUS_CHECKER_FUNCTION"

# # Parameters
$STACK_NAME = "spark-lambda-stack"
$REGION = "us-east-1"
$ACCOUNT_ID = (aws sts get-caller-identity --query "Account" --output text)
$ECR_REPO = "spark-lambda"

# Build and deploy
Write-Host "Deploying stack $STACK_NAME..."
sam deploy `
    --template-file spark-lambda/template.yaml `
    --stack-name $STACK_NAME `
    --region $REGION `
    --capabilities CAPABILITY_IAM `
    --image-repository "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/$ECR_REPO" `
    --no-confirm-changeset `
    --parameter-overrides ImageRepository=$ECR_REPO

Write-Host "Deployment complete!"

