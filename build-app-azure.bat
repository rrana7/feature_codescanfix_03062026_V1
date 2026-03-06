@echo off  
  
REM Delete the build folder if it exists  
if exist build (  
    echo Deleting existing build folder...  
    rmdir /s /q build  
)  
  
REM Create a new build folder  
echo Creating new build folder...  
mkdir build  

REM Copy global-bundle.pem to build directory
echo Copying global-bundle.pem to build directory...
copy global-bundle.pem build\

REM Copy package.json to build directory
echo Copying package.json to build directory...
copy package.json build\
copy package-lock.json build\

REM Copy libraries folder to build directory
echo Copying libraries folder to build directory...
if exist server\libraries (
    mkdir build\libraries
    xcopy /E /I /Y server\libraries build\libraries
)

REM Run obfuscateFiles.js to obfuscate backend files  
echo Running obfuscateFiles.js...  
node obfuscateFiles.js  
  
REM Check if obfuscateFiles.js was successful  
if %errorlevel% neq 0 (  
    echo obfuscateFiles.js failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)

REM Copy additional data files from src/data to build/data
echo Copying additional data files from src/data to build/data...
if exist src\data\allowableFileTypesInput.json (
    copy src\data\allowableFileTypesInput.json build\data\
)
if exist src\data\allowableFileTypesOutput.json (
    copy src\data\allowableFileTypesOutput.json build\data\
)
if exist src\data\allowableConditionOperators.json (
    copy src\data\allowableConditionOperators.json build\data\
)
if exist src\data\allowableJoinTypes.json (
    copy src\data\allowableJoinTypes.json build\data\
)
if exist src\data\allowableServiceTypes.json (
    copy src\data\allowableServiceTypes.json build\data\
)
if exist src\data\allowableConnectionTypes.json (
    copy src\data\allowableConnectionTypes.json build\data\
)
REM Note: allowableFileSources.js is already copied from server\data by obfuscateFiles.js
REM Do NOT copy from src\data as it uses ES6 modules and would break the backend

REM Run npm run build  
echo Running npm run build...  
npm run build  
  
REM Check if npm run build was successful  
if %errorlevel% neq 0 (  
    echo npm run build failed. Exiting...  
    pause  
    exit /b %errorlevel%  
)  
  
echo All tasks completed successfully.  
pause  
