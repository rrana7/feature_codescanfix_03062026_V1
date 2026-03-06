#!/bin/bash

# CI-friendly dockerize script for Azure ACR with env var overrides
# Defaults (can be overridden with environment variables in CI):

ACR_NAME="${ACR_NAME:-acruseaiamtdv2}"
IMAGE_NAME="${IMAGE_NAME:-kpmg-low-code}"
IMAGE_TAG="${IMAGE_TAG:-kpmg-low-code}"
ACR_PASSWORD="${ACR_PASSWORD:-}"

echo "Building and pushing Docker image to Azure ACR ($ACR_NAME.azurecr.io/$IMAGE_NAME:$IMAGE_TAG)"
# Login to Azure ACR using admin user only
if [ -z "$ACR_PASSWORD" ]; then
    echo "ACR_PASSWORD is not set. Exiting..."
    exit 1
fi
echo "Logging in to Azure ACR using admin user..."
docker login "$ACR_NAME.azurecr.io" --username "$ACR_NAME" --password "$ACR_PASSWORD"
if [ $? -ne 0 ]; then
    echo "Azure ACR login with admin user failed. Exiting..."
    exit 1
fi

# Build Docker image using the local image name
echo "Building Docker image ($IMAGE_NAME:$IMAGE_TAG)..."
docker build -t "$IMAGE_NAME:$IMAGE_TAG" .
if [ $? -ne 0 ]; then
    echo "Docker build failed. Exiting..."
    exit 1
fi

# Tag Docker image for ACR
echo "Tagging Docker image..."
docker tag "$IMAGE_NAME:$IMAGE_TAG" "$ACR_NAME.azurecr.io/$IMAGE_NAME:$IMAGE_TAG"

# Push to ACR
echo "Pushing to ACR..."
docker push "$ACR_NAME.azurecr.io/$IMAGE_NAME:$IMAGE_TAG"
if [ $? -ne 0 ]; then
    echo "Docker push failed. Exiting..."
    exit 1
fi

echo "All tasks completed successfully."
exit 0
