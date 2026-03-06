@echo off  

REM Docker build and push to Azure ACR
echo Building and pushing Docker image to Azure ACR...

REM Set your Azure Container Registry name
set ACR_NAME=acruseaiamtdv2
set IMAGE_NAME=kpmg-low-code
set ACR_PASSWORD=AFaCZQwCDzwEvQ4JmvkcBdAFqPM6Kh3Nd4vaWKoonVjR9nLQfON8JQQJ99CBACYeBjFEqg7NAAACAZCRfZA4

REM Login to Azure ACR
echo Logging in to Azure ACR...
echo %ACR_PASSWORD% | docker login %ACR_NAME%.azurecr.io --username %ACR_NAME% --password-stdin

REM Check if login was successful
if %errorlevel% neq 0 (  
    echo Azure ACR login failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

REM Build Docker image
echo Building Docker image...
docker build -t %IMAGE_NAME% .

REM Check if Docker build was successful
if %errorlevel% neq 0 (  
    echo Docker build failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

REM Tag Docker image for ACR
echo Tagging Docker image...
docker tag %IMAGE_NAME%:latest %ACR_NAME%.azurecr.io/%IMAGE_NAME%:latest

REM Push to ACR
echo Pushing to ACR...
docker push %ACR_NAME%.azurecr.io/%IMAGE_NAME%:latest

REM Check if push was successful
if %errorlevel% neq 0 (  
    echo Docker push failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

echo All tasks completed successfully.  
pause
