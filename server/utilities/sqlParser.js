const { Parser } = require('node-sql-parser');

// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Extracts table references from a SQL query using node-sql-parser.
 * Handles complex SQL patterns including:
 * - Basic table references (FROM table1)
 * - Joins (JOIN table2)
 * - Aliases (FROM table1 AS t1)
 * - Schema prefixes (FROM schema1.table1)
 * - Quoted identifiers (FROM "My Table")
 * - Subqueries (FROM (SELECT * FROM table3) t3)
 * - CTEs (WITH cte AS (SELECT * FROM table4))
 * - Multiple tables in FROM clause (FROM table1, table2)
 * 
 * @param {string} query - The SQL query to analyze
 * @returns {string[]} - Array of unique table names found in the query
 * 
 * @example
 * const query = `
 *   WITH cte AS (SELECT * FROM table4)
 *   SELECT t1.col1, t2.col2 
 *   FROM schema1.table1 AS t1 
 *   JOIN table2 t2 ON t1.id = t2.id
 *   JOIN (SELECT * FROM table3) t3 ON t2.id = t3.id
 * `;
 * const tables = extractTableReferences(query);
 * // Returns: ['table4', 'schema1.table1', 'table2', 'table3']
 */
function extractTableReferences(query) {
    if (!query) return [];

    const parser = new Parser();
    const tables = new Set();

    // Parse the SQL query into an AST
    const ast = parser.astify(query);

    // Recursively walk the AST to find table references
    const walkAst = (node) => {
        if (!node || typeof node !== 'object') return;

        // Handle table references
        if (node.type === 'table' || node.table) {
            const tableName = (node.table || '').trim().toLowerCase();
            if (node.schema) {
                const schema = (node.schema || '').trim().toLowerCase();
                tables.add(`${schema}.${tableName}`);
            } else {
                tables.add(tableName);
            }
        }

        // Recursively process all properties
        Object.values(node).forEach(value => {
            if (Array.isArray(value)) {
                value.forEach(item => walkAst(item));
            } else if (typeof value === 'object') {
                walkAst(value);
            }
        });
    };

    // Handle multiple statements if present
    const astArray = Array.isArray(ast) ? ast : [ast];
    astArray.forEach(statement => walkAst(statement));

    return Array.from(tables);
}

module.exports = {
    extractTableReferences
};
