#!/usr/bin/env node

/**
 * CLI Tool for Fabric Notebook Conversion
 * Usage: node convertFabricNotebook.js <input-file> [output-file] [options]
 */

const FabricNotebookConverter = require('../utilities/fabricNotebookConverter');
const fs = require('fs').promises;
const path = require('path');

async function main() {
    const args = process.argv.slice(2);

    if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
        showHelp();
        process.exit(0);
    }

    const inputFile = args[0];
    const outputFile = args[1] || inputFile.replace('.py', '_converted.py');
    
    const options = {
        preserveComments: !args.includes('--no-comments'),
        targetStorage: getArgValue(args, '--storage', 's3'),
        includeSparkInit: !args.includes('--no-spark-init')
    };

    console.log('🔍 Fabric Notebook Converter CLI');
    console.log('================================\n');

    try {
        // Check if input file exists
        await fs.access(inputFile);
        console.log(`📄 Input file: ${inputFile}`);

        // Initialize converter (now uses Bedrock directly like pysparkToJson)
        const converter = new FabricNotebookConverter();

        // Detect if it's a Fabric notebook
        console.log('\n🔍 Detecting Fabric notebook...');
        const detection = await converter.detectFabricNotebook(inputFile);

        console.log(`\n📊 Detection Results:`);
        console.log(`   Is Fabric Notebook: ${detection.isFabricNotebook ? '✅ YES' : '❌ NO'}`);
        console.log(`   Confidence: ${detection.confidence.toUpperCase()}`);
        console.log(`   Score: ${detection.score}`);
        console.log(`   Indicators: ${detection.indicators.join(', ')}`);
        
        if (detection.details) {
            console.log(`\n   Details:`);
            console.log(`   - Metadata blocks: ${detection.details.metadataBlocks}`);
            console.log(`   - Cell blocks: ${detection.details.cellBlocks}`);
            console.log(`   - Has lakehouse operations: ${detection.details.hasLakehouseOps ? 'Yes' : 'No'}`);
            console.log(`   - Has Fabric utils: ${detection.details.hasFabricUtils ? 'Yes' : 'No'}`);
        }

        if (!detection.isFabricNotebook && !args.includes('--force')) {
            console.log('\n⚠️  File does not appear to be a Fabric notebook.');
            console.log('   Use --force to convert anyway.\n');
            process.exit(1);
        }

        // Convert
        console.log('\n🔄 Converting notebook...');
        const result = await converter.convertFile(inputFile, outputFile, options);

        if (!result.success) {
            console.error(`\n❌ Conversion failed: ${result.error}\n`);
            process.exit(1);
        }

        console.log(`\n✅ Conversion successful!`);
        console.log(`   Output file: ${outputFile}`);
        console.log(`   Original size: ${result.originalSize} bytes`);
        console.log(`   Converted size: ${result.convertedSize} bytes`);
        console.log(`   Reduction: ${((1 - result.convertedSize / result.originalSize) * 100).toFixed(1)}%`);
        console.log(`\n🎉 Done!\n`);

    } catch (error) {
        console.error(`\n❌ Error: ${error.message}\n`);
        process.exit(1);
    }
}

function showHelp() {
    console.log(`
🔍 Fabric Notebook to Visual Flow Converter CLI

USAGE:
  node convertFabricNotebook.js <input-file> [output-file] [options]

ARGUMENTS:
  input-file     Path to Fabric notebook .py file (required)
  output-file    Path for converted file (optional, defaults to <input>_converted.py)

OPTIONS:
  --storage <type>       Target storage type (s3, hdfs, local) [default: s3]
  --no-comments          Remove node-type annotation comments
  --no-spark-init        Don't include Spark session initialization
  --force                Force conversion even if not detected as Fabric notebook
  -h, --help             Show this help message

EXAMPLES:
  # Basic conversion
  node convertFabricNotebook.js notebook.py

  # Specify output file
  node convertFabricNotebook.js input.py output.py

  # Use HDFS storage
  node convertFabricNotebook.js notebook.py --storage hdfs

  # Force conversion
  node convertFabricNotebook.js notebook.py --force

NOTE:
  This CLI uses a mock LLM for demonstration. In production, configure
  AWS Bedrock credentials to use actual Claude API for conversion.
`);
}

function getArgValue(args, flag, defaultValue) {
    const index = args.indexOf(flag);
    if (index !== -1 && index + 1 < args.length) {
        return args[index + 1];
    }
    return defaultValue;
}

// Run if called directly
if (require.main === module) {
    main().catch(error => {
        console.error('Fatal error:', error);
        process.exit(1);
    });
}

module.exports = { main };
