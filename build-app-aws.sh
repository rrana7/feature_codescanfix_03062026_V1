#!/bin/bash

# Non-interactive CI-friendly build script

# Delete the build folder if it exists
if [ -d build ]; then
    echo "Deleting existing build folder..."
    rm -rf build
fi

# Create a new build folder
echo "Creating new build folder..."
mkdir -p build

# Copy global-bundle.pem to build directory
echo "Copying global-bundle.pem to build directory..."
cp global-bundle.pem build/

# Copy package.json and lockfile
echo "Copying package files to build directory..."
cp package.json build/
cp package-lock.json build/

# Copy libraries folder to build directory
echo "Copying server libraries..."
mkdir -p build/libraries
cp -r server/libraries/* build/libraries/

# Run obfuscateFiles.js to obfuscate backend files
echo "Running obfuscateFiles.js..."
node obfuscateFiles.js
if [ $? -ne 0 ]; then
    echo "obfuscateFiles.js failed. Exiting..."
    exit 1
fi

# Copy additional data files from src/data to build/data
echo "Copying additional data files from src/data to build/data..."
if [ -f src/data/allowableFileTypesInput.json ]; then
    cp src/data/allowableFileTypesInput.json build/data/
fi
if [ -f src/data/allowableFileTypesOutput.json ]; then
    cp src/data/allowableFileTypesOutput.json build/data/
fi
if [ -f src/data/allowableConditionOperators.json ]; then
    cp src/data/allowableConditionOperators.json build/data/
fi
if [ -f src/data/allowableJoinTypes.json ]; then
    cp src/data/allowableJoinTypes.json build/data/
fi
if [ -f src/data/allowableServiceTypes.json ]; then
    cp src/data/allowableServiceTypes.json build/data/
fi
if [ -f src/data/allowableConnectionTypes.json ]; then
    cp src/data/allowableConnectionTypes.json build/data/
fi
# Note: allowableFileSources.js is already copied from server/data by obfuscateFiles.js
# Do NOT copy from src/data as it uses ES6 modules and would break the backend

# Run npm run build
echo "Running npm run build..."
npm run build
if [ $? -ne 0 ]; then
    echo "npm run build failed. Exiting..."
    exit 1
fi

echo "All tasks completed successfully."
exit 0
