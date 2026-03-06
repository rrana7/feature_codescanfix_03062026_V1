// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const alasql = require('alasql');
const { convertSQLSyntax } = require('./sqlSyntaxConverter.js');
const moment = require('moment');

/**
 * Perform SQL-like operations on DataFrames
 * @param {String} query - A SQL-like query
 * @param {Object} dataFrames - An object containing DataFrames to use in the query
 * @returns {DataFrame} - The result of the query
 */
async function sqlQuery(query, tableData) {
    // Build mapping of lowercase column names to original casing
    const columnMapping = {};
    tableData.forEach(td => {
        if (td.data[0]) {
            Object.keys(td.data[0]).forEach(key => {
                columnMapping[key.toLowerCase()] = key;
            });
        }
    });

    // Normalize data by converting all column names to lowercase
    const normalizedTableData = tableData.map(td => ({
        ...td,
        data: td.data.map(row => {
            const normalizedRow = {};
            Object.entries(row).forEach(([key, value]) => {
                normalizedRow[key.toLowerCase()] = value;
            });
            return normalizedRow;
        })
    }));

    // Extract AS clauses to preserve explicit aliases
    const aliases = {};
    const asPattern = /\bAS\s+(\w+)/gi;
    let match;
    while ((match = asPattern.exec(query)) !== null) {
        const alias = match[1];
        // Store the exact casing of the alias
        aliases[alias.toLowerCase()] = alias;
    }

    // Lowercase everything except quoted strings and AS clauses
    const normalizedQuery = convertSQLSyntax(query, 'sparkSQLToAlaSQL')
        .replace(
            /('[^']*'|"[^"]*")|(\bAS\s+\w+)|([^'"]+)/g, 
            (match, quoted, alias, unquoted) => {
                if (quoted) return quoted;
                if (alias) return alias;
                return unquoted.toLowerCase();
            }
        );

    // Create temporary tables with normalized data
    for (const td of normalizedTableData) {
        const tableName = td.alias.trim().toLowerCase();
        await alasql(`DROP TABLE IF EXISTS ${tableName}`);
        await alasql(`CREATE TABLE ${tableName}`);
        await alasql(`INSERT INTO ${tableName} SELECT * FROM ?`, [td.data]);
    }

    // Safety net: Find all table names referenced in FROM clauses
    const fromPattern = /\bFROM\s+([a-z_][a-z0-9_]*)/gi;
    const referencedTables = new Set();
    let fromMatch;
    while ((fromMatch = fromPattern.exec(normalizedQuery)) !== null) {
        referencedTables.add(fromMatch[1].toLowerCase());
    }

    // Create empty placeholder tables for any missing references
    const existingTables = new Set(normalizedTableData.map(td => td.alias.trim().toLowerCase()));
    for (const tableName of referencedTables) {
        if (!existingTables.has(tableName)) {
            // Create empty table (will add 0 rows if used in UNION ALL)
            await alasql(`DROP TABLE IF EXISTS ${tableName}`);
            await alasql(`CREATE TABLE ${tableName}`);
            console.warn(`[AlaSQL Warning] Created empty placeholder table: ${tableName} (not in inputData)`);
        }
    }

    // Register custom functions
    registerCustomFunctions();

    // Execute query
    const result = await alasql(normalizedQuery) || [];

    // Drop all temporary tables (including placeholders)
    const allTables = new Set([
        ...normalizedTableData.map(td => td.alias.trim().toLowerCase()),
        ...referencedTables
    ]);
    for (const tableName of allTables) {
        await alasql(`DROP TABLE IF EXISTS ${tableName}`);
    }

    // Restore original column casing, except for explicit aliases
    const finalResult = result.map(row => {
        const restoredRow = {};
        Object.entries(row).forEach(([key, value]) => {
            const lowerKey = key.toLowerCase();
            const updValue = value === undefined ? null : value;

            // If this is an explicit alias, use that exact casing
            if (aliases[lowerKey]) {
                restoredRow[aliases[lowerKey]] = updValue;
            } 
            // Otherwise use the original column casing
            else {
                restoredRow[columnMapping[lowerKey] || key] = updValue;
            }
        });
        return restoredRow;
    });

    return finalResult;
}

/**
 * Registers custom functions for use in AlaSQL queries
 * 
 * Functions:
 * - formatdate(date): Converts date to YYYY/MM/DD format
 * - decimal_format(number, length, precision): Formats number with specified length and decimal places
 */
function registerCustomFunctions() {
    // Format date to specified format
    alasql.fn.date_format = function(date, format) {
        if (!date || !format) return null;
    
        // Convert Hive format specifiers to moment.js format
        const formatMap = {
            'yyyy': 'YYYY',   // 4-digit year
            'yy': 'YY',       // 2-digit year
            'MM': 'MM',       // 2-digit month
            'M': 'M',         // 1-digit month
            'dd': 'DD',       // 2-digit day
            'd': 'D',         // 1-digit day
            'HH': 'HH',       // 2-digit hour (24-hour)
            'H': 'H',         // 1-digit hour (24-hour)
            'hh': 'hh',       // 2-digit hour (12-hour)
            'h': 'h',         // 1-digit hour (12-hour)
            'mm': 'mm',       // 2-digit minute
            'm': 'm',         // 1-digit minute
            'ss': 'ss',       // 2-digit second
            's': 's',         // 1-digit second
        };
    
        // Convert Hive format to moment format
        let momentFormat = format;
        Object.entries(formatMap).forEach(([hive, moment]) => {
            momentFormat = momentFormat.replace(new RegExp(hive, 'g'), moment);
        });
    
        return moment.utc(date).format(momentFormat);
    };

    // Converts a string to a date
    alasql.fn.to_date = function(dateStr, format) {
        if (!dateStr) return null;
    
        // If format is provided, use it to parse the date
        if (format) {
            // Convert Hive format specifiers to moment.js format
            const formatMap = {
                'yyyy': 'YYYY',
                'yy': 'YY',
                'MM': 'MM',
                'M': 'M',
                'dd': 'DD',
                'd': 'D',
                'HH': 'HH',
                'H': 'H',
                'hh': 'hh',
                'h': 'h',
                'mm': 'mm',
                'm': 'm',
                'ss': 'ss',
                's': 's'
            };

            // Convert Hive format to moment format
            let momentFormat = format;
            Object.entries(formatMap).forEach(([hive, moment]) => {
                momentFormat = momentFormat.replace(new RegExp(hive, 'g'), moment);
            });

            return moment.utc(dateStr, momentFormat).toDate();
        }

        // If no format provided, try to parse using moment's automatic parsing
        return moment.utc(dateStr).toDate();
    };

    // Custom function for incrementing dates
    alasql.fn.date_add = function(date, interval, unit) {
        if (!date || !interval || !unit) return null;
    
        // Convert to moment object
        const momentDate = moment.utc(date);
        
        // Normalize unit to lowercase
        unit = unit.toLowerCase();
    
        // Map of units
        const unitMap = {
            'month': 'months',
            'months': 'months',
            'day': 'days',
            'days': 'days',
            'year': 'years',
            'years': 'years',
            'hour': 'hours',
            'hours': 'hours',
            'minute': 'minutes',
            'minutes': 'minutes',
            'second': 'seconds',
            'seconds': 'seconds'
        };
    
        // Add the interval
        if (unitMap[unit]) {
            return momentDate.add(interval, unitMap[unit]).toDate();
        }
    
        return null;
    };
    
    // Format decimal with specified length and precision
    alasql.fn.decimal_format = function(number, length, precision) {
        if (number === null || number === undefined) return null;
        
        // Default precision to 2 if not specified
        if (precision === null || precision === undefined || precision === '') {
            return number;
        }
        
        // Convert to number and fix decimal places
        const formatted = Number(number).toFixed(precision);
        
        // If length is specified, pad with zeros on the left
        // if (length) {
        //     return formatted.padStart(length, '0');
        // }
        
        return formatted;
    };

    // Return current user (KLC app)
    alasql.fn.current_user = function() {
        return 'KPMG Low Code';
    };

    // Table-valued function to get column names from a table
    // Usage: SELECT * FROM COLUMN_NAMES('table_name')
    alasql.from.COLUMN_NAMES = function(tableName) {
        // Get the table object from AlaSQL
        const table = alasql.tables[tableName];
        
        if (!table || !table.data || table.data.length === 0) {
            return [];
        }

        // Get the first row to extract column names
        const firstRow = table.data[0];
        const columnNames = Object.keys(firstRow);

        // Return an array of objects with column_name property
        return columnNames.map(name => ({ column_name: name }));
    };
}

/**
 * Generates an ANSI SQL SELECT statement based on a given node object.
 * Supports single join key (string), key pair object ({left, right}), or array of key pairs.
 *
 * @param {object} node - The node object containing a key "props" with the properties for SQL generation.
 * @returns {string} - The generated ANSI SQL SELECT statement.
 */
function createSQL_Merge(node) {
    let { joinType, leftInput, rightInput, joinKey } = node.props;
    
    // Handle both object {id, alias, type} and string formats
    const leftAlias = (typeof leftInput === 'object' && leftInput?.alias) 
        ? leftInput.alias.trim().toLowerCase() 
        : (typeof leftInput === 'string' ? leftInput.trim().toLowerCase() : '');
    const rightAlias = (typeof rightInput === 'object' && rightInput?.alias) 
        ? rightInput.alias.trim().toLowerCase() 
        : (typeof rightInput === 'string' ? rightInput.trim().toLowerCase() : '');
    
    if (!leftAlias || !rightAlias) {
        throw new Error('Invalid leftInput or rightInput in data-merge node. Must have alias property.');
    }

    // Construct the full list of columns from both sources using aliases
    const selectColumns = `${ leftAlias }.*, ${ rightAlias }.*`;

    if(joinType == 'outer'){
        joinType = 'full outer';
    }

    // Cross join: no ON clause needed
    if (joinType === 'cross') {
        const sql = `SELECT ${selectColumns}\nFROM ${leftAlias} CROSS JOIN ${rightAlias};`;
        return sql;
    }

    // Normalize joinKey into array of {left, right} pairs (backward compatible)
    const keyPairs = normalizeJoinKeyPairs(joinKey);

    // Build ON clause with AND for multiple keys; wrap in brackets for AlaSQL
    const onClause = keyPairs
        .map(k => `${leftAlias}.[${k.left}] = ${rightAlias}.[${k.right}]`)
        .join(' AND ');

    const sql = `SELECT ${selectColumns}\nFROM ${leftAlias} ${joinType.toUpperCase()} JOIN ${rightAlias}\nON ${onClause};`;

    return sql;
}

/**
 * Normalizes any joinKey format into an array of {left, right} pairs.
 * Supports: string, {left, right} object, or array of either.
 *
 * @param {string|object|Array} joinKey - The join key in any supported format.
 * @returns {Array<{left: string, right: string}>} - Normalized array of key pairs.
 */
function normalizeJoinKeyPairs(joinKey) {
    if (Array.isArray(joinKey)) {
        return joinKey.map(k => {
            if (typeof k === 'string') return { left: k, right: k };
            return { left: k.left || k.leftKey || '', right: k.right || k.rightKey || '' };
        });
    }
    if (typeof joinKey === 'object' && joinKey !== null) {
        return [{ left: joinKey.left || joinKey.leftKey || '', right: joinKey.right || joinKey.rightKey || '' }];
    }
    // String — same column name on both sides
    return [{ left: joinKey, right: joinKey }];
}

/**
 * Generates an ANSI SQL SELECT statement from a transform mapping object array.
 * 
 * @param {string} tableName - The name of the table to select from.
 * @param {Array<Object>} transformMapping - An array of transformation mapping objects.
 *   Each object contains the following keys:
 *     - include (boolean): Whether to include the column in the SQL statement.
 *     - target (string): The target name for the column.
 *     - dataType (string): The data type to cast the column to. Can be 'string', 'numeric', 'boolean', or 'date'.
 *     - transform (string | null): The transformation logic for the column.
 *     - source (string): The source column name (used if transform is null).
 * @returns {string} The generated SQL SELECT statement.
 */
function createSQL_Transform(tableName, transformMapping) {
    // Initialize an array to hold the individual column clauses for the SELECT statement
    const selectComponents = transformMapping.reduce((components, column) => {
        if (column.include) {
            // Construct the SQL for this column
            let columnSQL = column.transform ? column.transform : (column.existing ? `[${ column.source }]` : '');
            if (columnSQL) {
                if (column.dataType) {
                    // Decode the custom data type to an SQL data type
                    const sqlDataType = decodeDataType(column.dataType, column.dataLength, column.dataPrecision);
                    columnSQL = `CAST(${ columnSQL } AS ${ sqlDataType })`;
                }
                // Wrap column alias in brackets to support special characters (%, spaces, etc.)
                columnSQL = `${ columnSQL } AS [${ column.target || column.source }]`;
                components.push(columnSQL);
            }
        }
        return components;
    }, []);

    // Join the individual column clauses with commas to form the final SELECT part
    const selectClause = selectComponents.join(', ');

    // Construct the final SQL SELECT statement
    return `SELECT ${ selectClause } FROM ${ tableName }`;
}

/**
 * Utility function to decode the custom data types into SQL data types.
 * 
 * @param {string} dataType - The custom data type. Can be 'string', 'numeric', 'boolean', or 'date'.
 * @param {number} [length] - The length for the 'string' data type or precision for 'numeric'.
 * @param {number} [precision] - The precision for the 'numeric' data type (scale).
 * @returns {string} The corresponding SQL data type.
 */
function decodeDataType(dataType, length, precision) {
    switch (dataType) {
        case 'string':
            return length ? `VARCHAR(${length})` : 'VARCHAR';
        case 'numeric':
            if (length && precision) {
                return `NUMERIC(${length}, ${precision})`;
            } else if (length) {
                return `NUMERIC(${length})`;
            } else {
                return 'NUMERIC';
            }
        case 'boolean':
            return 'BOOLEAN';
        case 'date':
            return 'DATE';
        default:
            throw new Error(`Unknown data type: ${dataType}`);
    }
}

/**
 * Returns a mapping of app operators to SQL operators.
 * 
 * @returns {Object} The operator mapping object.
 */
function getOperatorMap() {
    return {
        'is': '=',
        'is not': '<>',
        'is more than': '>',
        'is less than': '<',
        'is less than equal to': '<=',
        'is more than equal to': '>=',
        'is in': 'IN',
        'is not in': 'NOT IN',
        'is found in': 'LIKE',
        'is not found in': 'NOT LIKE',
        'contains': 'LIKE',
        'does not contain': 'NOT LIKE',
        'expression': ''
    };
}

/**
 * Generates an SQL SELECT query based on the decision table configuration.
 * 
 * @param {Object} node - The node object containing the decision table configuration.
 * @param {string} node.props.sourceName.alias - The alias of the source table.
 * @param {Object} node.props.decisionTable - The decision table object containing conditions, actions, and rules.
 * @param {Array} node.props.decisionTable.conditions - An array of condition objects.
 * @param {Array} node.props.decisionTable.actions - An array of action objects.
 * @param {Array} node.props.decisionTable.rules - An array of rule objects.
 * @param {Array} node.props.dataModelAttributes - An array of data model attributes used for mapping attribute expressions.
 * @returns {string} The generated SQL query text.
 */
function createSQL_DecisionTable(node) {
    const { sourceName, decisionTable, dataModelAttributes } = node.props;
    const { conditions, actions, rules } = decisionTable;

    // Get the operator mapping
    const operatorMap = getOperatorMap();

    // Add new attributes to the data model
    for (const action of actions) {
        if (action.newAttribute) {
            dataModelAttributes.push({
                name: `[${action.entity}.${action.attribute}]`,
                value: action
            });
        }
    }

    // Create the SELECT clause with case statements for each action
    const selectComponents = [];
    for (const attr of dataModelAttributes) {
        const actionIndex = actions.findIndex(action => action.entity === attr.value.entity && action.attribute === attr.value.attribute);
        
        if (actionIndex > -1) {
            const cases = [];
            for (const rule of rules) {
                // Loop over conditions and compile expressions
                const conditionExpressions = [];
                for (let j = 0; j < conditions.length; j++) {
                    const condition = { ...conditions[j], ...rule.conditions[j] };
                    if (condition.attribute && condition.operator && condition.value) {
                        const sqlOperator = operatorMap[condition.operator];
                        let conditionValue = condition.value;

                        // Handle special cases for LIKE and IN operators
                        if (sqlOperator === 'LIKE' || sqlOperator === 'NOT LIKE') {
                            conditionValue = `'%${conditionValue}%'`;
                        } else if (sqlOperator === 'IN' || sqlOperator === 'NOT IN') {
                            conditionValue = `(${conditionValue})`;
                        }

                        conditionExpressions.push(`${condition.attribute} ${sqlOperator} ${conditionValue}`);
                    }
                }

                // Compile the current action value
                const actionValue = rule.actions[actionIndex].value;
                const formattedActionValue = actionValue.replace(/\[|\]/g, '');

                // Combine conditions and action into case statement component
                if (conditionExpressions.length > 0) {
                    cases.push(`WHEN ${conditionExpressions.join(' AND ')} THEN ${formattedActionValue}`);
                } else {
                    cases.push(`ELSE ${formattedActionValue}`);
                }
            }

            const actionAttribute = actions[actionIndex];
            let caseStatement = `CASE ${cases.join(' ')} END`;
            if (actionAttribute.dataType) {
                const dataType = decodeDataType(actionAttribute.dataType);
                caseStatement = `CAST(${caseStatement} AS ${dataType})`;
            }
            selectComponents.push(`${caseStatement} AS ${actionAttribute.attribute}`);

        } else {
            selectComponents.push(attr.value.attribute);
        }
    }
    const selectClause = `SELECT ${selectComponents.join(', ')}`;

    // Create the FROM clause
    const fromClause = `FROM ${sourceName.alias}`;

    // Combine the clauses into the final SQL query
    const queryText = `${selectClause} ${fromClause};`;

    return queryText;
}

/**
 * Generates an SQL SELECT query based on the precondition configuration.
 * 
 * @param {Object} node - The node object containing the precondition configuration.
 * @param {string} node.props.sourceName.alias - The alias of the source table.
 * @param {Object} node.props.attribute - The attribute object containing the entity and attribute name.
 * @param {string} node.props.operator - The operator for the precondition.
 * @param {string} node.props.expression - The expression value for the precondition.
 * @returns {string} The generated SQL query text.
 */
function createSQL_DataFilter(node) {
    const { sourceName } = node.props;
    const tableName = sourceName.alias;
    const filterMode = node.props.filterMode || 'basic';

    // Get the operator mapping
    const operatorMap = getOperatorMap();

    let whereClause = '';

    if (filterMode === 'custom') {
        // Custom SQL mode - use the raw custom expression as the WHERE clause
        whereClause = node.props.customExpression || '';

    } else if (filterMode === 'multi') {
        // Multi-condition mode - build WHERE clause from conditions array
        const conditions = node.props.conditions || [];
        const validConditions = conditions.filter(c => c.attribute && c.operator && c.expression);

        const clauseParts = validConditions.map((condition, index) => {
            const attributeName = condition.attribute.attribute;
            const sqlOperator = operatorMap[condition.operator];
            let conditionValue = condition.expression;

            if (sqlOperator === 'LIKE' || sqlOperator === 'NOT LIKE') {
                conditionValue = `'%${conditionValue.replace(/'/g, '')}%'`;
            } else if (sqlOperator === 'IN' || sqlOperator === 'NOT IN') {
                const values = conditionValue.split(',').map(value => value.trim());
                conditionValue = `(${values.map(value => `'${value.replace(/'/g, '')}'`).join(', ')})`;
            } else if (sqlOperator === '') {
                // Expression operator - use raw value
            } else if ((sqlOperator === '>' || sqlOperator === '<' || sqlOperator === '>=' || sqlOperator === '<=') && !isNaN(conditionValue)) {
                // Numeric comparison - do not wrap in quotes
                conditionValue = conditionValue;
            } else {
                conditionValue = `'${conditionValue.replace(/'/g, "''")}'`;
            }

            const clause = sqlOperator === '' ? conditionValue : `[${attributeName}] ${sqlOperator} ${conditionValue}`;

            // Add logic connector (AND/OR) before this condition (except the first)
            if (index > 0) {
                const logic = validConditions[index - 1].logic || 'AND';
                return `${logic} ${clause}`;
            }
            return clause;
        });

        whereClause = clauseParts.join(' ');

    } else {
        // Basic mode (default) - original single-condition behavior
        const { attribute, operator, expression } = node.props;
        const attributeName = attribute.attribute;

        if (operator && expression) {
            const sqlOperator = operatorMap[operator];
            let conditionValue = expression;

            if (sqlOperator === 'LIKE' || sqlOperator === 'NOT LIKE') {
                conditionValue = `'%${conditionValue.replace(/'/g, '')}%'`;
            } else if (sqlOperator === 'IN' || sqlOperator === 'NOT IN') {
                const values = conditionValue.split(',').map(value => value.trim());
                conditionValue = `(${values.map(value => `'${value.replace(/'/g, '')}'`).join(', ')})`;
            } else if ((sqlOperator === '>' || sqlOperator === '<' || sqlOperator === '>=' || sqlOperator === '<=') && !isNaN(conditionValue)) {
                // Numeric comparison - do not wrap in quotes
                conditionValue = conditionValue;
            } else {
                conditionValue = `'${conditionValue.replace(/'/g, "''")}'`;
            }

            if (sqlOperator === '') {
                whereClause = conditionValue;
            } else {
                whereClause = `[${attributeName}] ${sqlOperator} ${conditionValue}`;
            }
        }
    }

    const sqlQuery = `SELECT * FROM ${tableName} WHERE ${whereClause}`;

    return sqlQuery;
}

/**
 * Generates an SQL SELECT query for evaluating a decision-point branch's conditions.
 * Supports multiple conditions combined with AND logic.
 *
 * @param {string} tableName - The alias of the source table.
 * @param {Array} conditions - Array of condition objects with attribute, operator, and expression.
 * @returns {string} The generated SQL query text.
 */
function createSQL_DecisionPointBranch(tableName, conditions) {
    const operatorMap = getOperatorMap();

    const whereClauses = conditions.map(condition => {
        const { attribute, operator, expression } = condition;
        const attributeName = attribute.attribute;
        const sqlOperator = operatorMap[operator];
        let conditionValue = expression;

        if (sqlOperator === 'LIKE' || sqlOperator === 'NOT LIKE') {
            conditionValue = `'%${conditionValue.replace(/'/g, '')}%'`;
        } else if (sqlOperator === 'IN' || sqlOperator === 'NOT IN') {
            const values = conditionValue.split(',').map(value => value.trim());
            conditionValue = `(${values.map(value => `'${value.replace(/'/g, '')}'`).join(', ')})`;
        } else if (sqlOperator !== '') {
            // Wrap non-numeric values in quotes for basic comparison operators
            if (isNaN(conditionValue) || conditionValue.trim() === '') {
                conditionValue = `'${conditionValue.replace(/'/g, "''")}'`;
            }
        }

        if (sqlOperator === '') {
            return conditionValue;
        }

        return `${attributeName} ${sqlOperator} ${conditionValue}`;
    });

    return `SELECT * FROM ${tableName} WHERE ${whereClauses.join(' AND ')}`;
}

module.exports = {
    sqlQuery,
    createSQL_Merge,
    createSQL_Transform,
    createSQL_DecisionTable,
    createSQL_DataFilter,
    createSQL_DecisionPointBranch,
    decodeDataType
};