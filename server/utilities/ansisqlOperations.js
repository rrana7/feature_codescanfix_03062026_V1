// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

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
            let columnSQL = column.transform ? column.transform : (column.existing ? column.source : '');
            if (columnSQL) {
                if (column.dataType) {
                    // Decode the custom data type to an SQL data type
                    const sqlDataType = decodeDataType(column.dataType, column.dataLength, column.dataPrecision);
                    columnSQL = `CAST(${columnSQL} AS ${sqlDataType})`;
                }
                // Wrap column alias in brackets to support special characters (%, spaces, etc.)
                columnSQL = `${columnSQL} AS [${column.target || column.source}]`;
                components.push(columnSQL);
            }
        }
        return components;
    }, []);

    // Join the individual column clauses with commas to form the final SELECT part
    const selectClause = selectComponents.join(', ');

    // Construct the final SQL SELECT statement
    return `SELECT ${selectClause} FROM ${tableName};`;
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
                name: `${action.entity}.${action.attribute}`,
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
    return `${selectClause} ${fromClause};`;
}

/**
 * Generates an ANSI SQL SELECT statement based on a given node object.
 * Supports single join key (string), key pair object ({left, right}), or array of key pairs.
 *
 * @param {object} node - The node object containing a key "props" with the properties for SQL generation.
 * @returns {string} - The generated ANSI SQL SELECT statement.
 */
function createSQL_Merge(node) {
    let { joinType, leftInput, rightInput, joinKey, joinFieldInfo } = node.props;
    
    // Handle both object {id, alias, type} and string formats
    const leftAlias = (typeof leftInput === 'object' && leftInput?.alias) 
        ? leftInput.alias.trim() 
        : (typeof leftInput === 'string' ? leftInput.trim() : '');
    const rightAlias = (typeof rightInput === 'object' && rightInput?.alias) 
        ? rightInput.alias.trim() 
        : (typeof rightInput === 'string' ? rightInput.trim() : '');
    
    if (!leftAlias || !rightAlias) {
        throw new Error('Invalid leftInput or rightInput in data-merge node. Must have alias property.');
    }

    // Construct the full list of columns from both sources using aliases
    let selectColumns = `${leftAlias}.*, ${rightAlias}.*`;
    
    // Normalize joinKey into array of {left, right} pairs (backward compatible)
    const keyPairs = normalizeJoinKeyPairs(joinKey);
    
    // If we have field selection info from Alteryx SelectConfiguration, build proper field list
    if (joinFieldInfo && joinFieldInfo.includeAllOthers) {
        const leftExcluded = [];
        const rightExcluded = [];
        
        // Parse excluded fields to separate Left_ and Right_ prefixes
        for (const field of joinFieldInfo.excludedFields) {
            if (field.startsWith('Left_')) {
                leftExcluded.push(field.substring(5)); // Remove "Left_" prefix
            } else if (field.startsWith('Right_')) {
                rightExcluded.push(field.substring(6)); // Remove "Right_" prefix
            }
        }
        
        // Build SELECT clause with exclusions
        const selectParts = [];
        
        // Add left side - if there are exclusions, we need explicit column listing
        if (leftExcluded.length > 0) {
            // For now, use * and note exclusions in comment
            // Full implementation would require schema knowledge
            selectParts.push(`${leftAlias}.*`);
            if (leftExcluded.length > 0) {
                // Note: In production, we'd explicitly list columns excluding these
                selectParts.push(`/* Exclude from ${leftAlias}: ${leftExcluded.join(', ')} */`);
            }
        } else {
            selectParts.push(`${leftAlias}.*`);
        }
        
        // Add right side - if there are exclusions, we need explicit column listing
        if (rightExcluded.length > 0) {
            // For now, use * and note exclusions in comment
            // Full implementation would require schema knowledge
            selectParts.push(`${rightAlias}.*`);
            if (rightExcluded.length > 0) {
                selectParts.push(`/* Exclude from ${rightAlias}: ${rightExcluded.join(', ')} */`);
            }
        } else {
            selectParts.push(`${rightAlias}.*`);
        }
        
        selectColumns = selectParts.join(', ');
    }

    // Map join types to standard SQL
    const joinTypeMap = {
        'outer': 'FULL OUTER',
        'inner': 'INNER',
        'left': 'LEFT OUTER',
        'right': 'RIGHT OUTER',
        'cross': 'CROSS'
    };

    const standardJoinType = joinTypeMap[joinType.toLowerCase()] || 'INNER';

    // Cross join: no ON clause needed
    if (joinType.toLowerCase() === 'cross') {
        return `SELECT ${selectColumns} FROM ${leftAlias} CROSS JOIN ${rightAlias};`;
    }

    // Build ON clause with AND for multiple keys
    const onClause = keyPairs
        .map(k => `${leftAlias}.[${k.left}] = ${rightAlias}.[${k.right}]`)
        .join(' AND ');

    return `SELECT ${selectColumns} FROM ${leftAlias} ${standardJoinType} JOIN ${rightAlias} ON ${onClause};`;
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
                conditionValue = `'%${conditionValue}%'`;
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
                conditionValue = `'%${conditionValue}%'`;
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

    return `SELECT * FROM ${tableName} WHERE ${whereClause};`;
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
 * Utility function to decode the custom data types into SQL data types.
 * 
 * @param {string} dataType - The custom data type. Can be 'string', 'numeric', 'boolean', or 'date'.
 * @param {number} [length] - The length for string types or precision for numeric.
 * @param {number} [precision] - The precision for numeric types (scale).
 * @returns {string} The corresponding SQL data type.
 */
function decodeDataType(dataType, length, precision) {
    switch (dataType?.toLowerCase()) {
        case 'string':
            return length ? `VARCHAR(${length})` : 'STRING';
        case 'numeric':
            if (length && precision) {
                return `NUMERIC(${length}, ${precision})`;
            } else if (length) {
                return `NUMERIC(${length})`;
            }
            return 'NUMERIC';
        case 'boolean':
            return 'BOOLEAN';
        case 'date':
            return 'DATE';
        default:
            throw new Error(`Unknown data type: ${dataType}`);
    }
}

/**
 * Generates an SQL SELECT query for evaluating a decision-point branch's conditions.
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
            conditionValue = `'%${conditionValue}%'`;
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

    return `SELECT * FROM ${tableName} WHERE ${whereClauses.join(' AND ')};`;
}

module.exports = {
    createSQL_Transform,
    createSQL_DecisionTable,
    createSQL_Merge,
    createSQL_DataFilter,
    createSQL_DecisionPointBranch,
    decodeDataType
};