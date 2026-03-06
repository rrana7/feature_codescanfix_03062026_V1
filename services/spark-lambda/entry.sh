#!/bin/bash

# Basic environment check
if [ ! -x "/opt/java/openjdk/bin/java" ]; then
    echo "Error: Java executable not found"
    exit 1
fi

# Set basic Spark configuration
export SPARK_LOCAL_IP=127.0.0.1
export SPARK_LOCAL_HOSTNAME=localhost

# Execute the Lambda handler
if [ -z "${AWS_LAMBDA_RUNTIME_API}" ]; then
    exec /usr/bin/aws-lambda-rie /usr/bin/python3 -m awslambdaric $1
else
    exec /usr/bin/python3 -m awslambdaric $1
fi
