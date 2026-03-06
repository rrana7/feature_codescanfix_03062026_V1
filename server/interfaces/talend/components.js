// components.js

const componentConfig = require('./config');

function mapComponent(node, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentName = node.$.componentName;
    const mapComponentFunction = {
        'tFileInputDelimited': handleInputFile,
        'tFileInputXML': handleInputFile,
        'tFileInputParquet': handleInputFile,
        'tFileInputJSON': handleInputFile,
        'tS3Get': mapToInputFile,
        'tFixedFlowInput': mapToInputFile,
        'tS3Put': mapToOutputFile,
        'tFileOutputDelimited': handleOutputFile,
        'tFileOutputParquet': handleOutputFile,
        'tMap': handleMapping, // Add tMap mapping
        'tRedshiftRow': handleSqlQuery,
        'tSQLRow': handleSqlQuery,
        'tRedshiftInput': handleDatabaseInput,
        'tHiveInput': handleDatabaseInput,
        'tHiveOutput': handleDatabaseOutput,
        'tJDBCInput': handleDatabaseInput,
        'tJDBCOutput': handleDatabaseOutput,
        'tAggregateRow': handleAggregation,
        'tFilterRow': handleFilterRow,
        'tFilterColumn': handleFilterCol,
        'tUnite': handleUnite,
        'tReplicate': handleReplicate,
        // 'tFixedFlowInput': mapToInputFile,
        'tPartition': handlePartition
    } [componentName];

    if (!mapComponentFunction) {
        console.warn(`No mapping function found for component ${componentName}. Skipping node.`);
        return null;
    } else {
        return mapComponentFunction(node, componentName, nodeIndex, processType, skippedNodes, componentMapping);
    }

}


function getConnections(processType, skippedNodes, componentMapping) {
    return processType.connection.map(conn => {
        const sourceId = conn.$.source;
        const targetId = conn.$.target;

        if (skippedNodes.has(sourceId)) {
            return null;
        }

        if (skippedNodes.has(targetId)) {
            const newTarget = findNextValidTarget(conn.$.target, processType, skippedNodes);
            const newTargetId = componentMapping[newTarget]?.id || conn.$.newTarget;
            if (newTargetId) {
                return {
                    source: sourceId,
                    target: newTarget,
                    type: conn.$.connectorName,
                    rowName: conn.$.label,
                };
            }
            return null;
        }

        return { source: sourceId, target: targetId, type: conn.$.connectorName, rowName: conn.$.label };
    }).filter(conn => conn !== null);
}

function findNextValidTarget(currentTarget, processType, skippedNodes) {
    let nextConnection = processType.connection.find(conn => conn.$.source === currentTarget);
    while (nextConnection && skippedNodes.has(nextConnection.$.target)) {
        nextConnection = processType.connection.find(conn => conn.$.source === nextConnection.$.target);
    }
    return nextConnection ? nextConnection.$.target : null;
}



function handleAggregation(node, componentType, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();


    const connection = getConnections(processType, skippedNodes, componentMapping)
    const sourceConnections = connection.filter(conn => conn.target === uniqueName);
    // processType.connection.find(conn => conn.$.target === uniqueName);
    // if (!connection) {
    //   throw new Error(`No connection found for target ${uniqueName}`);
    // }


    const inputTable = sourceConnections.map(conn => {
        return (conn.source.split("_").length === 2) ? conn.source.split("_")[1].toLowerCase() : conn.source.toLowerCase();
    });

    const groupByParam = node.elementParameter.find(param => param.$.name === 'GROUP_BY');
    const operationsParam = node.elementParameter.find(param => param.$.name === 'OPERATIONS');

    // Ensure groupByParam and operationsParam are defined
    const groupByCols = groupByParam.elementValuePair.map(pair => pair.elementParameter[0]._)

    const operations = operationsParam && Array.isArray(operationsParam.elementValuePair) ?
        operationsParam.elementValuePair.map(pair => {
            const inputColumn = pair.elementParameter[0]._;
            const operation = pair.elementParameter[1]._;
            const outputColumn = pair.elementParameter[2]._;
            return operation && inputColumn && outputColumn ? `${operation.toUpperCase()}(CAST(${inputColumn} as FLOAT)) AS ${outputColumn}` : null;
        }).filter(Boolean) :
        [];

    // Check if groupByCols or operations is empty and handle accordingly
    if (groupByCols.length === 0 || operations.length === 0) {
        throw new Error('Group by columns or operations are not properly defined.');
    }

    const query = `
      SELECT ${groupByCols.concat(operations).join(", ")}
      FROM ${inputTable}
      GROUP BY ${groupByCols.join(", ")};
  `.trim();

    const properties = {
        ...mapProps(node, componentConfigForNode.props),
        queryText: query,
    };

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id,
        alias,
        properties,
    };
}



function handleFilterRow(node, componentType, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const connection = getConnections(processType, skippedNodes, componentMapping)
    if (!connection) {
        throw new Error(`No connection found for target ${uniqueName}`);
    }
    const sourceConnections = connection.filter(conn => conn.target === uniqueName);
    const inputTable = sourceConnections.map(conn => {
        return (conn.source.split("_").length === 2) ? conn.source.split("_")[1].toLowerCase() : conn.source.toLowerCase();
    });
    const scheme = node.metadata[0];
    const schemaColumns = extractColumnsFromSchema(scheme);


    const conditionsByParam = node.elementParameter.find(param => param.$.name === 'CONDITIONS');
    const filterConditions = conditionsByParam.elementValuePair.map(pair => {
        const filterCol = pair.elementParameter.find(e => e.$.name === 'FILTER_COL')._;
        const filterFunction = pair.elementParameter.find(e => e.$.name === 'FILTER_FUNCTION')._;
        const filterValue = pair.elementParameter.find(e => e.$.name === 'VALUE')._;

        const filterFunctionMap = {
            'EQUALS': '=',
            'GREATER': '>',
            'LESS': '<',
            'GREATER_OR_EQUAL': '>=',
            'LESS_OR_EQUAL': '<=',
            'NOT_EQUAL': '<>'
        };

        const sqlOperator = filterFunctionMap[filterFunction];

        if (!sqlOperator) {
            throw new Error(`Unknown filter function: ${filterFunction}`);
        }

        return `${filterCol} ${sqlOperator} ${filterValue}`;
    });

    const whereClause = filterConditions.join(' AND ');



    const query = `
  SELECT ${schemaColumns.join(", ")}
  FROM ${inputTable}
  ${whereClause ? `WHERE ${whereClause}` : ''};
`.trim();


    const properties = {
        ...mapProps(node, componentConfigForNode.props),
        queryText: query,
    };

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id,
        alias,
        properties,
    };
}

function handleFilterCol(node, componentType, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const connection = getConnections(processType, skippedNodes, componentMapping)
    if (!connection) {
        throw new Error(`No connection found for target ${uniqueName}`);
    }
    const sourceConnections = connection.filter(conn => conn.target === uniqueName);
    const inputTable = sourceConnections.map(conn => {
        return (conn.source.split("_").length === 2) ? conn.source.split("_")[1].toLowerCase() : conn.source.toLowerCase();
    });

    const metaData = node.metadata[0];
    const metaColumns = extractColumnsFromSchema(metaData);

    const query = `
  SELECT ${metaColumns.join(", ")}
  FROM ${inputTable}
`.trim();


    const properties = {
        ...mapProps(node, componentConfigForNode.props),
        queryText: query,
    };

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id,
        alias,
        properties,
    };
}

function handleUnite(node, componentType, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();
    // Find the source tables connected to the tUnite component


    const connection = getConnections(processType, skippedNodes, componentMapping)


    const sourceConnections = connection.filter(conn => conn.target === uniqueName);
    // if (sourceConnections.length < 2) {
    //     throw new Error(`tUnite component requires at least two input connections.`);
    // }
    // Extract table names and columns
    const tableNames = sourceConnections.map(conn => {
        return (conn.source.split("_").length === 2) ? conn.source.split("_")[1].toLowerCase() : conn.source.toLowerCase();
    });



    const schema = node.metadata[0];
    const schemaColumns = extractColumnsFromSchema(schema);

    // Construct the SQL query for union
    const unionQueries = tableNames.map(tableName => {
        return `
        SELECT ${schemaColumns.join(", ")}
        FROM ${tableName}
    `.trim();
    });

    const query = unionQueries.join('\nUNION ALL\n');

    const properties = {
        ...mapProps(node, componentConfigForNode.props),
        queryText: query,
    };

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id,
        alias,
        properties,
    };
}

function handleReplicate(node, componentType, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentConfigForNode = componentConfig[componentType];
    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    // Step 1. Identify the input connection to the tReplicate node
    // const inputConnection = processType.connection.find(conn => conn.$.target === uniqueName);
    // if (!inputConnection) {
    //     throw new Error(`No input connection found for target ${uniqueName}`);
    // }

    // const inputTable = 
    //   (inputConnection.$.source.split("_").length === 2) ? inputConnection.$.source.split("_")[1].toLowerCase() : inputConnection.$.source.toLowerCase();

    // // Step 2. Identify the source connections that will fan out from the tReplicate node
    // const sourceConnections = processType.connection.filter(conn => conn.$.source === uniqueName);




    const connection = getConnections(processType, skippedNodes, componentMapping)
    if (!connection) {
        throw new Error(`No connection found for target ${uniqueName}`);
    }
    const sourceConnections = connection.filter(conn => conn.target === uniqueName);
    const inputTable = sourceConnections.map(conn => {
        return (conn.source.split("_").length === 2) ? conn.source.split("_")[1].toLowerCase() : conn.source.toLowerCase();
    });


    // if (sourceConnections.length < 2) {
    //     throw new Error(`tReplicate component requires at least two output connections.`);
    // }

    // Step 3. Connect the input to the tReplicate node
    const outputTables = sourceConnections.map(conn => {
        const outputTable =
            (conn.target.split("_").length === 2) ? conn.target.split("_")[1].toLowerCase() : conn.target.toLowerCase();
        return outputTable;
    });

    const properties = {
        name: uniqueName,
        type: componentType,
        id,
        alias,
        inputTable,
        outputTables,
    };

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id,
        alias,
        properties,
    };
}


function handlePartition(node, componentType, nodeIndex, processType, skippedNodes, componentMapping) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();
    // Find the source tables connected to the tUnite component
    const connection = getConnections(processType, skippedNodes, componentMapping)
    if (!connection) {
        throw new Error(`No connection found for target ${uniqueName}`);
    }
    const sourceConnections = connection.filter(conn => conn.target === uniqueName);
    const inputTable = sourceConnections.map(conn => {
        return (conn.source.split("_").length === 2) ? conn.source.split("_")[1].toLowerCase() : conn.source.toLowerCase();
    });



    const schema = node.elementParameter.find(param => param.$.name === 'SCHEMA');

    const schemaColumns = extractColumnsFromPartition(schema);

    // Construct the SQL query for union

    const query = `
SELECT ${schemaColumns.join(", ")}
FROM ${inputTable}
`.trim();

    const properties = {
        ...mapProps(node, componentConfigForNode.props),
        queryText: query,
    };

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id,
        alias,
        properties,
    };
}

// Function to extract columns from schema
function extractColumnsFromSchema(schemaNode) {
    if (!schemaNode || !schemaNode.column) {
        throw new Error('Schema node does not contain columns');
    }
    return schemaNode.column.map(column => column.$.name);
}

// Function to extract columns from schema
function extractColumnsFromPartition(schemaNode) {
    if (!schemaNode) {
        throw new Error('Schema node does not contain columns');
    }
    return schemaNode.elementValue
        .filter(elementValue => elementValue.$.elementRef === 'SCHEMA_COLUMN')
        .map(elementValue => elementValue.$.value);
}
// Utility function to map properties
function mapProps(node, configProps) {
    const props = {};
    Object.keys(configProps).forEach((key) => {
        const { source, paramName, value } = configProps[key];

        if (source === 'static') {
            props[key] = value;
        } else if (source === 'xml') {
            const param = node.elementParameter.find(param => param.$.name === paramName);
            props[key] = param ? param.$.value : '';
        }
    });
    return props;
}

// Utility function to get alias
function getComponentAlias(node) {
    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME')?.$.value || '';
    return (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();
}

/**
 * Handle input file components
 */
function mapToInputFile(node, componentName, nodeIndex) {
    componentName = 'tFileInputDelimited';
    const componentConfigForNode = componentConfig[componentName];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentName,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}

// Handle transformation of tMap component   still in progress 
function handleMappingWIP(node, componentType, nodeIndex) {
    const config = componentConfig.tMap;
    const inputTable = node.elementParameter.find(param => param.$.name === 'INPUT_TABLE');
    const outputTable = node.elementParameter.find(param => param.$.name === 'OUTPUT_TABLE');
    const lookupTable = node.elementParameter.find(param => param.$.name === 'LOOKUP_TABLE');
    const joinConditions = node.elementParameter.find(param => param.$.name === 'JOIN_CONDITIONS');

    if (!inputTable || !outputTable || !lookupTable || !joinConditions) {
        throw new Error('Missing required tables or join conditions in tMap configuration.');
    }

    const inputCols = inputTable.elementValuePair.map(pair => pair.elementParameter.find(param => param.$.name === 'OUTPUT_COLUMN').$.value);
    const expressions = outputTable.elementValuePair.map(pair => pair.elementParameter.find(param => param.$.name === 'EXPRESSION').$.value);
    const lookupCols = lookupTable.elementValuePair.map(pair => pair.elementParameter.find(param => param.$.name === 'OUTPUT_COLUMN').$.value);
    const joinClause = joinConditions.elementValuePair.map(pair => {
        const leftCol = pair.elementParameter.find(param => param.$.name === 'LEFT_COLUMN').$.value;
        const rightCol = pair.elementParameter.find(param => param.$.name === 'RIGHT_COLUMN').$.value;
        return `${leftCol} = ${rightCol}`;
    }).join(' AND ');

    const selectClause = inputCols.concat(lookupCols).map((col, index) => `${expressions[index]} AS ${col}`).join(', ');
    const query = `
      SELECT ${selectClause}
      FROM input_table
      LEFT JOIN lookup_table ON ${joinClause}
  `.trim();

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = getComponentAlias(node);
    const properties = {
        ...mapProps(node, config.props),
        query,
    };

    return {
        name: componentType,
        type: 'sql-query',
        id,
        alias,
        properties,
    };
}

function mapToOutputFile(node, componentName, nodeIndex) {
    componentName = 'tFileOutputParquet';
    const componentConfigForNode = componentConfig[componentName];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentName,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}

/**
 * Handle input file components
 */
function handleInputFile(node, componentName, nodeIndex) {
    const componentConfigForNode = componentConfig[componentName];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentName,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}

function handleDatabaseInput(node, componentName, nodeIndex) {
    const componentConfigForNode = componentConfig[componentName];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();
    // const configProps = ['dataBackbone', 'alias', 'QUERY']
    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentName,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}


/**
 * Handle SQL query components
 */
function handleSqlQuery(node, componentType, nodeIndex) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}

/**
 * Handle output file components
 */
function handleOutputFile(node, componentType, nodeIndex) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}

function handleDatabaseOutput(node, componentType, nodeIndex) {
    const componentConfigForNode = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = (uniqueName.split("_").length === 2) ? uniqueName.split("_")[1].toLowerCase() : uniqueName.toLowerCase();

    const properties = mapProps(node, componentConfigForNode.props);

    return {
        name: componentType,
        type: componentConfigForNode.type,
        id: id,
        alias: alias,
        properties,
    };
}

function handleMapping(node, componentType, nodeIndex) {
    const config = componentConfig[componentType];

    const uniqueName = node.elementParameter.find(param => param.$.name === 'UNIQUE_NAME').$.value;
    const id = `dndnode_${nodeIndex}`;
    const alias = getComponentAlias(node);

    const inputTable = node.elementParameter.find(param => param.$.name === 'INPUT_TABLE');
    const outputTable = node.elementParameter.find(param => param.$.name === 'OUTPUT_TABLE');
    const lookupTable = node.elementParameter.find(param => param.$.name === 'LOOKUP_TABLE');
    const joinConditions = node.elementParameter.find(param => param.$.name === 'JOIN_CONDITIONS');

    if (!inputTable || !outputTable || !lookupTable || !joinConditions) {
        throw new Error('Missing required tables or join conditions in tMap configuration.');
    }

    const inputCols = inputTable.elementValuePair.map(pair => pair.elementParameter.find(param => param.$.name === 'OUTPUT_COLUMN').$.value);
    const expressions = outputTable.elementValuePair.map(pair => pair.elementParameter.find(param => param.$.name === 'EXPRESSION').$.value);
    const lookupCols = lookupTable.elementValuePair.map(pair => pair.elementParameter.find(param => param.$.name === 'OUTPUT_COLUMN').$.value);
    const joinClause = joinConditions.elementValuePair.map(pair => {
        const leftCol = pair.elementParameter.find(param => param.$.name === 'LEFT_COLUMN').$.value;
        const rightCol = pair.elementParameter.find(param => param.$.name === 'RIGHT_COLUMN').$.value;
        return `${leftCol} = ${rightCol}`;
    }).join(' AND ');

    const selectClause = inputCols.concat(lookupCols).map((col, index) => `${expressions[index]} AS ${col}`).join(', ');
    const queryText = `
        SELECT ${selectClause}
        FROM input_table
        LEFT JOIN lookup_table ON ${joinClause}
    `.trim();

    const properties = {
        ...mapProps(node, config.props),
        queryText,
    };

    return {
        name: componentType,
        type: 'sql-query', // or another suitable type
        id,
        alias,
        properties,
    };
}

module.exports = {
    mapComponent
};