@echo off  

REM Docker build and push to AWS ECR
echo Building and pushing Docker image to AWS ECR...

REM Prompt for image tag
echo.
set /p IMAGE_TAG="Enter image tag (press Enter for 'latest'): "
if "%IMAGE_TAG%"=="" set IMAGE_TAG=latest
echo Using tag: %IMAGE_TAG%
echo.

REM Login to AWS ECR
echo Logging in to AWS ECR...
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin 345594590874.dkr.ecr.us-east-1.amazonaws.com

REM Check if login was successful
if %errorlevel% neq 0 (  
    echo AWS ECR login failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

REM Build Docker image
echo Building Docker image...
docker build -t kpmg-low-code:%IMAGE_TAG% .

REM Check if Docker build was successful
if %errorlevel% neq 0 (  
    echo Docker build failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

REM Tag Docker image for ECR
echo Tagging Docker image...
docker tag kpmg-low-code:%IMAGE_TAG% 345594590874.dkr.ecr.us-east-1.amazonaws.com/kpmg-low-code:%IMAGE_TAG%

REM Also tag as latest if a specific tag was provided
if not "%IMAGE_TAG%"=="latest" (
    echo Also tagging as 'latest'...
    docker tag kpmg-low-code:%IMAGE_TAG% 345594590874.dkr.ecr.us-east-1.amazonaws.com/kpmg-low-code:latest
)

REM Push to ECR
echo Pushing to ECR...
docker push 345594590874.dkr.ecr.us-east-1.amazonaws.com/kpmg-low-code:%IMAGE_TAG%

REM Also push latest tag if a specific tag was provided
if not "%IMAGE_TAG%"=="latest" (
    echo Pushing 'latest' tag...
    docker push 345594590874.dkr.ecr.us-east-1.amazonaws.com/kpmg-low-code:latest
)

REM Check if push was successful
if %errorlevel% neq 0 (  
    echo Docker push failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

echo All tasks completed successfully.
echo Image pushed with tag: %IMAGE_TAG%
if not "%IMAGE_TAG%"=="latest" echo Also pushed as: latest
pause