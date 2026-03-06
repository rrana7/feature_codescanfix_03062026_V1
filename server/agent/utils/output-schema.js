// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const { z } = require('zod');

/**
 * Maps persona field types to Zod schema constructors.
 * All fields are nullable and optional to allow graceful coercion.
 */
const ZOD_TYPE_MAP = {
    text:    () => z.string().nullable().optional(),
    number:  () => z.coerce.number().nullable().optional(),
    boolean: () => z.coerce.boolean().nullable().optional(),
    date:    () => z.string().nullable().optional()   // ISO-8601 string
};

/**
 * Builds a Zod schema from persona output field definitions.
 *
 * @param {Array<Object>} outputFields - Array of { fieldName, fieldType, fieldDescription }
 * @returns {import('zod').ZodArray} Zod schema representing z.array(z.object({ ... }))
 */
function buildZodSchemaFromFields(outputFields) {
    if (!outputFields || outputFields.length === 0) return null;

    const shape = {};
    for (const field of outputFields) {
        const factory = ZOD_TYPE_MAP[field.fieldType] || ZOD_TYPE_MAP.text;
        let fieldSchema = factory();
        if (field.fieldDescription) {
            fieldSchema = fieldSchema.describe(field.fieldDescription);
        }
        shape[field.fieldName] = fieldSchema;
    }

    return z.array(z.object(shape));
}

/**
 * Generates prompt instructions describing the required output schema columns.
 * Inserted into the system prompt so the LLM knows which fields to return.
 *
 * @param {Array<Object>} outputFields - Array of { fieldName, fieldType, fieldDescription }
 * @param {string} outputMode - 'tabular' or 'document'
 * @returns {string} Prompt instruction block
 */
function buildSchemaPromptInstructions(outputFields, outputMode = 'tabular') {
    if (!outputFields || outputFields.length === 0) return '';

    const fieldLines = outputFields.map(f => {
        const desc = f.fieldDescription ? ` — ${f.fieldDescription}` : '';
        return `  - "${f.fieldName}" (${f.fieldType})${desc}`;
    });

    const exampleObj = {};
    for (const f of outputFields) {
        switch (f.fieldType) {
            case 'number':  exampleObj[f.fieldName] = 0; break;
            case 'boolean': exampleObj[f.fieldName] = true; break;
            case 'date':    exampleObj[f.fieldName] = '2025-01-15'; break;
            default:        exampleObj[f.fieldName] = `<${f.fieldDescription || f.fieldName}>`; break;
        }
    }

    if (outputMode === 'tabular') {
        return `
REQUIRED OUTPUT SCHEMA:
Your JSON array MUST contain objects with EXACTLY these fields (no more, no fewer):
${fieldLines.join('\n')}

Example row:
${JSON.stringify(exampleObj, null, 2)}

- Every row must include ALL listed fields.
- Use null for any field whose value cannot be determined.
- Do NOT add extra fields beyond those listed above.
- Field names must match exactly (case-sensitive).
`;
    } else {
        // Document mode — instruct the agent to return a JSON array of structured objects
        // which will then be rendered into the chosen document format
        return `
REQUIRED OUTPUT SCHEMA:
Although your output mode is document, a structured schema has been defined.
You MUST return your final answer as a valid JSON array of objects with EXACTLY these fields:
${fieldLines.join('\n')}

Example row:
${JSON.stringify(exampleObj, null, 2)}

- Every row must include ALL listed fields.
- Use null for any field whose value cannot be determined.
- Do NOT add extra fields beyond those listed above.
- Field names must match exactly (case-sensitive).
- Do NOT wrap in markdown code fences.
- Your ENTIRE final message must be ONLY the JSON array — no commentary before or after.

The system will automatically render this structured data into the chosen document format.
`;
    }
}

/**
 * Validates and coerces parsed rows against the output field definitions.
 * Missing fields are filled with null; type mismatches are coerced where possible.
 *
 * @param {Array<Object>} rows - Parsed JSON array from agent output
 * @param {Array<Object>} outputFields - Array of { fieldName, fieldType, fieldDescription }
 * @returns {{ rows: Array<Object>, warnings: string[] }} Coerced rows and any warnings
 */
function validateAndCoerceOutput(rows, outputFields) {
    if (!outputFields || outputFields.length === 0) {
        return { rows, warnings: [] };
    }

    const warnings = [];
    const fieldNames = outputFields.map(f => f.fieldName);
    const fieldTypeMap = {};
    for (const f of outputFields) {
        fieldTypeMap[f.fieldName] = f.fieldType;
    }

    const coercedRows = rows.map((row, rowIdx) => {
        const coercedRow = {};

        for (const fieldName of fieldNames) {
            const rawValue = row[fieldName];
            const fieldType = fieldTypeMap[fieldName];

            if (rawValue === undefined || rawValue === null) {
                coercedRow[fieldName] = null;
                if (rawValue === undefined) {
                    warnings.push(`Row ${rowIdx + 1}: Missing field "${fieldName}" — filled with null`);
                }
                continue;
            }

            // Attempt type coercion
            try {
                switch (fieldType) {
                    case 'number': {
                        const num = Number(rawValue);
                        if (isNaN(num)) {
                            warnings.push(`Row ${rowIdx + 1}: Field "${fieldName}" value "${rawValue}" is not a valid number — kept as-is`);
                            coercedRow[fieldName] = rawValue;
                        } else {
                            coercedRow[fieldName] = num;
                        }
                        break;
                    }
                    case 'boolean': {
                        if (typeof rawValue === 'boolean') {
                            coercedRow[fieldName] = rawValue;
                        } else {
                            const lower = String(rawValue).toLowerCase().trim();
                            if (['true', '1', 'yes'].includes(lower)) {
                                coercedRow[fieldName] = true;
                            } else if (['false', '0', 'no'].includes(lower)) {
                                coercedRow[fieldName] = false;
                            } else {
                                warnings.push(`Row ${rowIdx + 1}: Field "${fieldName}" value "${rawValue}" is not a valid boolean — kept as-is`);
                                coercedRow[fieldName] = rawValue;
                            }
                        }
                        break;
                    }
                    case 'date': {
                        // Accept as string — validate it looks like a date
                        const str = String(rawValue);
                        const parsed = Date.parse(str);
                        if (isNaN(parsed)) {
                            warnings.push(`Row ${rowIdx + 1}: Field "${fieldName}" value "${rawValue}" is not a valid date — kept as-is`);
                            coercedRow[fieldName] = str;
                        } else {
                            // Normalize to ISO string
                            coercedRow[fieldName] = new Date(parsed).toISOString().split('T')[0];
                        }
                        break;
                    }
                    case 'text':
                    default:
                        coercedRow[fieldName] = String(rawValue);
                        break;
                }
            } catch {
                coercedRow[fieldName] = rawValue;
                warnings.push(`Row ${rowIdx + 1}: Field "${fieldName}" coercion failed — kept original value`);
            }
        }

        // Warn about extra fields not in the schema
        for (const key of Object.keys(row)) {
            if (!fieldNames.includes(key)) {
                warnings.push(`Row ${rowIdx + 1}: Extra field "${key}" not in schema — removed`);
            }
        }

        return coercedRow;
    });

    if (warnings.length > 0) {
        console.warn(`[Output Schema] ${warnings.length} warning(s) during output coercion:\n  ${warnings.slice(0, 10).join('\n  ')}${warnings.length > 10 ? `\n  ... and ${warnings.length - 10} more` : ''}`);
    }

    return { rows: coercedRows, warnings };
}

/**
 * Renders structured JSON data into a Markdown document for PDF/DOCX output.
 * Converts each row's key-value pairs into readable Markdown sections.
 *
 * @param {Array<Object>} rows - Validated/coerced JSON rows
 * @param {Array<Object>} outputFields - Field definitions for ordering and labeling
 * @param {string} title - Document title
 * @returns {string} Markdown content
 */
function renderStructuredDataAsMarkdown(rows, outputFields, title = 'Agent Output') {
    const lines = [`# ${title}\n`];

    if (rows.length === 0) {
        lines.push('No data returned.\n');
        return lines.join('\n');
    }

    // Build a display-name map from fieldName → fieldDescription or formatted name
    const displayNames = {};
    for (const f of outputFields) {
        displayNames[f.fieldName] = f.fieldDescription || formatFieldName(f.fieldName);
    }

    if (rows.length === 1) {
        // Single-row: render as a key-value list
        const row = rows[0];
        for (const f of outputFields) {
            const val = row[f.fieldName];
            lines.push(`**${displayNames[f.fieldName]}:** ${val !== null && val !== undefined ? val : 'N/A'}\n`);
        }
    } else {
        // Multi-row: render as a Markdown table
        const headers = outputFields.map(f => displayNames[f.fieldName]);
        const fieldNames = outputFields.map(f => f.fieldName);

        lines.push('| ' + headers.join(' | ') + ' |');
        lines.push('| ' + headers.map(() => '---').join(' | ') + ' |');

        for (const row of rows) {
            const cells = fieldNames.map(fn => {
                const val = row[fn];
                return val !== null && val !== undefined ? String(val).replace(/\|/g, '\\|') : 'N/A';
            });
            lines.push('| ' + cells.join(' | ') + ' |');
        }
    }

    return lines.join('\n');
}

/**
 * Renders structured JSON data as XML content.
 *
 * @param {Array<Object>} rows - Validated/coerced JSON rows
 * @param {Array<Object>} outputFields - Field definitions
 * @param {string} rootElement - Root element name
 * @returns {string} XML content
 */
function renderStructuredDataAsXML(rows, outputFields, rootElement = 'agent-output') {
    const fieldNames = outputFields.map(f => f.fieldName);
    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<${rootElement}>\n`;

    for (const row of rows) {
        xml += '  <record>\n';
        for (const fn of fieldNames) {
            const val = row[fn];
            const escaped = val !== null && val !== undefined
                ? String(val).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                : '';
            xml += `    <${fn}>${escaped}</${fn}>\n`;
        }
        xml += '  </record>\n';
    }

    xml += `</${rootElement}>`;
    return xml;
}

/**
 * Formats a snake_case or camelCase field name into a display label.
 * @param {string} name
 * @returns {string}
 */
function formatFieldName(name) {
    return name
        .replace(/([A-Z])/g, ' $1')
        .replace(/[_-]/g, ' ')
        .trim()
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
}

module.exports = {
    buildZodSchemaFromFields,
    buildSchemaPromptInstructions,
    validateAndCoerceOutput,
    renderStructuredDataAsMarkdown,
    renderStructuredDataAsXML
};
