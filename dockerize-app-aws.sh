#!/bin/bash

# CI-friendly dockerize script with env var overrides
# Defaults (can be overridden with environment variables in CI):

AWS_REGION="${AWS_REGION:-us-east-1}"
ECR_ACCOUNT="${ECR_ACCOUNT:-345594590874}"
# default repo if not supplied (workflow provides via ECR_REPO input)
ECR_REPO="${ECR_REPO:-kpmg-low-code}"
# local image name (can be different from ECR repo), workflow passes IMAGE_NAME
IMAGE_NAME="${IMAGE_NAME:-test-app}"
IMAGE_TAG="${IMAGE_TAG:-latest}"

echo "Building and pushing Docker image to AWS ECR ($ECR_ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com/$ECR_REPO:$IMAGE_TAG) using local image name $IMAGE_NAME:$IMAGE_TAG"

# Login to AWS ECR
echo "Logging in to AWS ECR..."
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $ECR_ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
if [ $? -ne 0 ]; then
    echo "AWS ECR login failed. Exiting..."
    exit 1
fi

# Build Docker image using the local image name
echo "Building Docker image ($IMAGE_NAME:$IMAGE_TAG)..."
docker build -t $IMAGE_NAME:$IMAGE_TAG .
if [ $? -ne 0 ]; then
    echo "Docker build failed. Exiting..."
    exit 1
fi

# Tag Docker image (local -> ECR repo)
echo "Tagging Docker image..."
docker tag $IMAGE_NAME:$IMAGE_TAG $ECR_ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com/$ECR_REPO:$IMAGE_TAG

# Push to ECR
echo "Pushing to ECR..."
docker push $ECR_ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com/$ECR_REPO:$IMAGE_TAG
if [ $? -ne 0 ]; then
    echo "Docker push failed. Exiting..."
    exit 1
fi

echo "All tasks completed successfully."
exit 0
