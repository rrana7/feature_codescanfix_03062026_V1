# Parameters
$STACK_NAME = "glue-spark-sql-dev"

# Get the Lambda function names
$PROCESSOR_FUNCTION = aws cloudformation describe-stacks `
    --stack-name $STACK_NAME `
    --query 'Stacks[0].Outputs[?OutputKey==`TriggerFunctionName`].OutputValue' `
    --output text  # Changed from ProcessorFunctionName to TriggerFunctionName

$STATUS_CHECKER_FUNCTION = aws cloudformation describe-stacks `
    --stack-name $STACK_NAME `
    --query 'Stacks[0].Outputs[?OutputKey==`StatusCheckerFunctionName`].OutputValue' `
    --output text

if (-not $PROCESSOR_FUNCTION -or -not $STATUS_CHECKER_FUNCTION) {
    Write-Host "Error: Could not retrieve Lambda function names. Make sure the stack is deployed."
    Write-Host "Processor Function: $PROCESSOR_FUNCTION"
    Write-Host "Status Checker Function: $STATUS_CHECKER_FUNCTION"
    exit 1
}

Write-Host "Starting performance test..."
Write-Host "Stack Name: $STACK_NAME"
Write-Host "Processor Function: $PROCESSOR_FUNCTION"
Write-Host "Status Checker Function: $STATUS_CHECKER_FUNCTION"

# Run the test
$START_TIME = Get-Date
Write-Host "Test started at: $START_TIME"

node ./src/spark-test-client/test-direct-lambda.js $PROCESSOR_FUNCTION $STATUS_CHECKER_FUNCTION ./src/spark-test-client/workflow2.json

$END_TIME = Get-Date
$DURATION = ($END_TIME - $START_TIME).TotalSeconds

Write-Host "`nTest Summary:"
Write-Host "Start Time: $START_TIME"
Write-Host "End Time: $END_TIME"
Write-Host "Total Duration: $DURATION seconds"
