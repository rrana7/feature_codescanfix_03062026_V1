const JavaScriptObfuscator = require('javascript-obfuscator');
const fs = require('fs');
const path = require('path');

const serverDir = './server';
const buildDir = './build';

// Define reserved names for specific files
const fileSpecificReservedNames = {
    'jsOperations.js': [
        'Data',
        'finance',
        'XDate',
        'gef',
        'gepsf',
        'endEvent',
        'endProcess',
        'fatalErrorArray',
        'execLog'
    ],
    'executeNodeJS.js': [
        'dataObj',
        'fatalErrorArray',
        'execLog',
        'endEvent',
        'endProcess'
    ]
};

// Create the build directory if it doesn't exist
if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir);
}

// Function to obfuscate a single file
function obfuscateFile(filePath, outputPath) {
    const code = fs.readFileSync(filePath, 'utf-8');
    const fileName = path.basename(filePath);

    // Get reserved names for this specific file, or use empty array if none specified
    const reservedNamesForFile = fileSpecificReservedNames[fileName] || [];

    const obfuscationResult = JavaScriptObfuscator.obfuscate(code, {
        selfDefending: true,
        reservedNames: reservedNamesForFile
    });
    fs.writeFileSync(outputPath, obfuscationResult.getObfuscatedCode());
}

// Function to copy a non-JS file
function copyFile(filePath, outputPath) {
    fs.copyFileSync(filePath, outputPath);
}

// Function to process files and directories recursively
function processDirectory(dirPath, outputDirPath, processSubdirectories) {
    // Create the output directory if it doesn't exist
    if (!fs.existsSync(outputDirPath)) {
        fs.mkdirSync(outputDirPath, {
            recursive: true
        });
    }

    const files = fs.readdirSync(dirPath);
    files.forEach(file => {
        const filePath = path.join(dirPath, file);
        const outputPath = path.join(outputDirPath, file);
        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
            if (processSubdirectories.includes(file)) {
                processDirectory(filePath, outputPath, []);
            }
        } else if (path.extname(file) === '.js') {
            obfuscateFile(filePath, outputPath);
        } else {
            copyFile(filePath, outputPath);
        }
    });
}

// Start processing the server directory and its subfolders
const foldersToProcess = [
    {
        folder: serverDir,
        processSubdirectories: ['data', 'interfaces', 'utilities', 'middlewares', 'routes']
    },
    {
        folder: path.join(serverDir, 'interfaces'),
        processSubdirectories: ['talend']
    },
    {
        folder: path.join(serverDir, 'agent'),
        processSubdirectories: ['prompts', 'tools', 'utils']
    },
];

foldersToProcess.forEach(({
    folder,
    processSubdirectories
}) => {
    const outputFolder = path.join(buildDir, path.relative(serverDir, folder));
    processDirectory(folder, outputFolder, processSubdirectories);
});