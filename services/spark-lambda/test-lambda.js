// test-lambda.js
const AWS = require('aws-sdk');
const fs = require('fs');

// Configure AWS SDK
AWS.config.update({ region: 'us-east-1' });
const lambda = new AWS.Lambda();

// Read workflow.json
const workflow = JSON.parse(fs.readFileSync('workflows/kyc-demo.json', 'utf8'));

// Function to invoke Lambda
async function testLambda() {
    const params = {
        FunctionName: 'spark-lambda-stack-SparkProcessor-zBrZCiMRAMuV',
        Payload: JSON.stringify(workflow)
    };

    try {
        console.log('Invoking Lambda function...');
        const response = await lambda.invoke(params).promise();
        
        console.log('Response Status Code:', response.StatusCode);
        console.log('Response Payload:', JSON.parse(response.Payload));
        if (response.FunctionError) {
            console.error('Function Error:', response.FunctionError);
        }
    } catch (error) {
        console.error('Error invoking Lambda:', error);
    }
}

testLambda();
