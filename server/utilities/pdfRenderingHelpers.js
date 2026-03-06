/**
 * PDF Rendering Helpers
 * 
 * Reusable functions for rendering content to PDFKit documents with syntax highlighting,
 * table rendering, and markdown formatting support.
 */

const hljs = require('highlight.js');

/**
 * Renders HTML content to PDF with support for tables, code blocks, headers, and inline formatting
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} content - HTML content to render
 * @param {Object} colors - Color palette
 */
function renderContentToPDF(doc, content, colors) {
    // Extract and mark tables before processing
    const tables = [];
    let tableCounter = 0;
    let processedContent = content.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (match) => {
        tables.push(match);
        return `\n___TABLE_${tableCounter++}___\n`;
    });

    // Strip HTML tags but preserve structure
    let text = processedContent
        .replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')  // Remove title tags
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, '\n```\n$1\n```\n')
        .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, '\n```\n$1\n```\n')
        .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '\n## $1\n')
        .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '\n## $1\n')
        .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '\n### $1\n')
        .replace(/<h4[^>]*>(.*?)<\/h4>/gi, '\n#### $1\n')
        .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<li[^>]*>(.*?)<\/li>/gi, '• $1\n')
        .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
        .replace(/<b[^>]*>(.*?)<\/b>/gi, '**$1**')
        .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
        .replace(/<i[^>]*>(.*?)<\/i>/gi, '*$1*')
        .replace(/<code[^>]*>(.*?)<\/code>/gi, '`$1`')
        .replace(/<[^>]+>/g, '')
        .replace(/<\/?\w+[^>]*>/g, '')  // Catch any remaining HTML tags
        .replace(/<[^>]*$/gm, '')        // Catch incomplete tags at end of lines
        .replace(/^[^<]*>/gm, '')        // Catch incomplete tags at start of lines
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'")
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&#\d+;/g, '')
        .replace(/&[a-zA-Z]+;/g, '')
        .replace(/[\u0080-\u00FF]/g, '');

    // Parse lines and render with formatting
    const lines = text.split('\n');
    let inCodeBlock = false;
    let codeBlockContent = [];
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Check for table markers
        if (line.trim().startsWith('___TABLE_')) {
            const tableIndex = parseInt(line.trim().match(/___TABLE_(\d+)___/)[1]);
            if (tables[tableIndex]) {
                renderTable(doc, tables[tableIndex], colors);
                doc.moveDown(0.3);
            }
            continue;
        }
        
        // Check for code block markers
        if (line.trim() === '```') {
            if (inCodeBlock) {
                // End of code block - detect if it's XML/SQL and render
                renderCodeBlock(doc, codeBlockContent.join('\n'), colors);
                codeBlockContent = [];
                inCodeBlock = false;
                doc.moveDown(0.3);
            } else {
                // Start of code block
                inCodeBlock = true;
                doc.moveDown(0.2);
            }
            continue;
        }
        
        // Collect code block content
        if (inCodeBlock) {
            codeBlockContent.push(line);
            continue;
        }
        
        // Auto-detect XML/SQL code blocks (multi-line tags)
        // Be very specific to avoid matching prose text
        const trimmedLine = line.trim();
        const isXmlStart = trimmedLine.match(/^<\?xml|^<[A-Z][a-zA-Z0-9_-]*>/);
        const isSqlStart = trimmedLine.match(/^(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM|CREATE\s+(TABLE|INDEX|VIEW|PROCEDURE|FUNCTION)|ALTER\s+TABLE|DROP\s+TABLE)\s/i);
        
        if (isXmlStart || isSqlStart) {
            // Look ahead to collect full code block
            const codeLines = [line];
            let j = i + 1;
            
            // For SQL, look for lines that continue the statement (indented, or have SQL keywords, or end with ;)
            // For XML, look for lines with XML tags
            while (j < lines.length) {
                const nextLine = lines[j].trim();
                
                // Empty lines are OK
                if (nextLine.length === 0) {
                    codeLines.push(lines[j]);
                    j++;
                    continue;
                }
                
                // Check if line looks like code continuation
                const looksLikeXml = nextLine.match(/^<[^>]+>|^<\/[^>]+>|^\s+\w+=/);
                const looksLikeSql = nextLine.match(/^(FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AND|OR|ORDER\s+BY|GROUP\s+BY|HAVING|UNION|SET|VALUES|INTO)\s/i) ||
                                     lines[j].match(/^\s+\w+/) || // Indented continuation
                                     nextLine.match(/[,;()\[\]]/) || // SQL punctuation
                                     nextLine.match(/^[A-Z_][A-Z0-9_]*\s+[A-Z]/i); // Column definitions like "customer_id VARCHAR2(50)"
                
                if ((isXmlStart && looksLikeXml) || (isSqlStart && looksLikeSql)) {
                    codeLines.push(lines[j]);
                    j++;
                    
                    // Stop if we hit a line ending with semicolon or closing XML tag
                    if (nextLine.match(/;$|<\/[^>]+>$/)) {
                        break;
                    }
                } else {
                    // Line doesn't look like code continuation - stop
                    break;
                }
            }
            
            // Only treat as code block if we collected multiple lines or found code markers
            if (codeLines.length > 1 || line.trim().match(/;$/)) {
                renderCodeBlock(doc, codeLines.join('\n'), colors);
                i = j - 1;
                doc.moveDown(0.3);
                continue;
            }
        }
        
        if (!line.trim()) {
            doc.moveDown(0.2);
            continue;
        }

        // Check for headers
        if (line.startsWith('#### ')) {
            doc.fontSize(11).fillColor(colors.darkBlue).font('Helvetica-Bold');
            doc.text(line.substring(5).trim(), { align: 'left' });
            doc.fontSize(10).fillColor(colors.black).font('Helvetica');
            doc.moveDown(0.2);
        } else if (line.startsWith('### ')) {
            doc.fontSize(12).fillColor(colors.darkBlue).font('Helvetica-Bold');
            doc.text(line.substring(4).trim(), { align: 'left' });
            doc.fontSize(10).fillColor(colors.black).font('Helvetica');
            doc.moveDown(0.25);
        } else if (line.startsWith('## ')) {
            doc.fontSize(14).fillColor(colors.navy).font('Helvetica-Bold');
            doc.text(line.substring(3).trim(), { align: 'left' });
            doc.fontSize(10).fillColor(colors.black).font('Helvetica');
            doc.moveDown(0.3);
        } else if (line.startsWith('# ')) {
            doc.fontSize(16).fillColor(colors.navy).font('Helvetica-Bold');
            doc.text(line.substring(2).trim(), { align: 'left' });
            doc.fontSize(10).fillColor(colors.black).font('Helvetica');
            doc.moveDown(0.4);
        } else if (line.trim().startsWith('• ')) {
            // Bullet point - render with indent then reset position
            const savedX = doc.x;
            renderFormattedLine(doc, line.trim(), colors, 15);
            doc.x = savedX;
        } else {
            // Regular text with inline formatting
            renderFormattedLine(doc, line.trim(), colors, 0);
        }
        
        if (line.trim().length > 0 && !line.startsWith('#')) {
            doc.moveDown(0.1);
        }
    }
}

/**
 * Renders a code block with syntax highlighting
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} code - Code content
 * @param {Object} colors - Color palette
 */
function renderCodeBlock(doc, code, colors) {
    // Define syntax highlighting colors
    const syntaxColors = {
        keyword: '#0000FF',      // Blue for keywords (SELECT, FROM, WHERE, etc.)
        string: '#A31515',       // Red for strings
        number: '#098658',       // Green for numbers
        comment: '#008000',      // Green for comments
        function: '#795E26',     // Brown for functions
        operator: '#000000',     // Black for operators
        tag: '#800000',          // Maroon for XML tags
        attribute: '#FF0000',    // Red for XML attributes
        default: '#00008B'       // Dark blue default
    };

    // Auto-detect language
    let language = 'plaintext';
    const trimmedCode = code.trim();
    
    if (trimmedCode.match(/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\s/i)) {
        language = 'sql';
    } else if (trimmedCode.match(/^<\?xml|^</)) {
        language = 'xml';
    } else if (trimmedCode.match(/^(import|from|def|class|if|for|while)\s/)) {
        language = 'python';
    } else if (trimmedCode.match(/^(function|const|let|var|class)\s/)) {
        language = 'javascript';
    }

    try {
        if (language === 'plaintext') {
            throw new Error('Plaintext - skip highlighting');
        }

        // Highlight code
        const highlighted = hljs.highlight(code, { language, ignoreIllegals: true });
        
        console.log(`[PDF Generation] Highlighting ${language} code, relevance: ${highlighted.relevance}`);

        // Simple approach: Strip HTML tags but track what type each segment is
        const htmlOutput = highlighted.value;
        const segments = [];
        
        // Parse HTML into segments with their types
        let currentPos = 0;
        const spanRegex = /<span class="hljs-([^"]+)">([^<]*)<\/span>/g;
        let lastIndex = 0;
        let match;
        
        while ((match = spanRegex.exec(htmlOutput)) !== null) {
            // Add any text before this span as default
            if (match.index > lastIndex) {
                const plainText = htmlOutput.substring(lastIndex, match.index);
                if (plainText) {
                    segments.push({ type: 'default', text: plainText });
                }
            }
            
            // Add the highlighted segment
            segments.push({ type: match[1], text: match[2] });
            lastIndex = spanRegex.lastIndex;
        }
        
        // Add any remaining text
        if (lastIndex < htmlOutput.length) {
            const remaining = htmlOutput.substring(lastIndex);
            if (remaining) {
                segments.push({ type: 'default', text: remaining });
            }
        }

        // Now render line by line with proper colors
        doc.font('Courier').fontSize(8);
        
        let currentLine = [];
        
        for (const segment of segments) {
            const lines = segment.text.split('\n');
            
            for (let i = 0; i < lines.length; i++) {
                if (i > 0) {
                    // New line detected - render current line first
                    renderCodeLine(doc, currentLine, syntaxColors);
                    currentLine = [];
                }
                
                if (lines[i].length > 0) {
                    currentLine.push({ type: segment.type, text: lines[i] });
                }
            }
        }
        
        // Render any remaining line
        if (currentLine.length > 0) {
            renderCodeLine(doc, currentLine, syntaxColors);
        }
        
    } catch (error) {
        // Fallback to plain rendering if highlighting fails
        console.log('[PDF Generation] Using plain text rendering for code:', error.message);
        
        const lines = code.split('\n');
        doc.font('Courier')
           .fontSize(8)
           .fillColor(colors.darkBlue);
        
        lines.forEach(line => {
            if (line.trim()) {
                doc.text(line, { indent: 15 });
            } else {
                doc.moveDown(0.1);
            }
        });
    }
    
    doc.font('Helvetica').fillColor(colors.black).fontSize(10);
}

/**
 * Helper function to render a single line of code with multiple colored segments
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {Array} segments - Array of {type, text} objects
 * @param {Object} syntaxColors - Color mapping for token types
 */
function renderCodeLine(doc, segments, syntaxColors) {
    if (segments.length === 0 || segments.every(s => !s.text.trim())) {
        doc.moveDown(0.1);
        return;
    }
    
    segments.forEach((segment, index) => {
        // Map token type to color
        let color = syntaxColors.default;
        const type = segment.type;
        
        if (type.includes('keyword') || type.includes('built_in')) {
            color = syntaxColors.keyword;
        } else if (type.includes('string')) {
            color = syntaxColors.string;
        } else if (type.includes('number')) {
            color = syntaxColors.number;
        } else if (type.includes('comment')) {
            color = syntaxColors.comment;
        } else if (type.includes('function') || type.includes('title')) {
            color = syntaxColors.function;
        } else if (type.includes('tag') || type.includes('name')) {
            color = syntaxColors.tag;
        } else if (type.includes('attr')) {
            color = syntaxColors.attribute;
        } else if (type.includes('operator') || type.includes('punctuation')) {
            color = syntaxColors.operator;
        }
        
        doc.fillColor(color);
        
        if (index === 0) {
            doc.text(segment.text, { indent: 15, continued: segments.length > 1 });
        } else {
            doc.text(segment.text, { continued: index < segments.length - 1 });
        }
    });
}

/**
 * Renders an HTML table to PDF
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} tableHtml - HTML table content
 * @param {Object} colors - Color palette
 */
function renderTable(doc, tableHtml, colors) {
    // Parse table structure
    const rows = [];
    const rowMatches = tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
    
    for (const rowMatch of rowMatches) {
        const cells = [];
        const cellMatches = rowMatch[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi);
        
        for (const cellMatch of cellMatches) {
            const cellText = cellMatch[1]
                .replace(/<[^>]+>/g, '')
                .replace(/&nbsp;/g, ' ')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&quot;/g, '"')
                .trim();
            cells.push(cellText);
        }
        
        if (cells.length > 0) {
            rows.push(cells);
        }
    }
    
    if (rows.length === 0) return;
    
    // Calculate column widths
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const numCols = Math.max(...rows.map(r => r.length));
    const colWidth = pageWidth / numCols;
    const cellPadding = 3;
    
    // Render table
    let currentY = doc.y;
    
    rows.forEach((row, rowIndex) => {
        const startX = doc.page.margins.left;
        
        // Calculate row height based on content
        const isHeader = rowIndex === 0;
        let maxHeight = 20; // minimum height
        
        // Pre-calculate height needed for each cell
        row.forEach((cell) => {
            if (isHeader) {
                doc.font('Helvetica-Bold').fontSize(9);
            } else {
                doc.font('Helvetica').fontSize(8);
            }
            
            const textHeight = doc.heightOfString(cell, {
                width: colWidth - (cellPadding * 2)
            });
            maxHeight = Math.max(maxHeight, textHeight + (cellPadding * 2));
        });
        
        const rowHeight = maxHeight;
        
        // Check if we need a new page
        if (currentY + rowHeight > doc.page.height - doc.page.margins.bottom) {
            doc.addPage();
            currentY = doc.y;
        }
        
        // Render cells
        row.forEach((cell, colIndex) => {
            const x = startX + (colIndex * colWidth);
            const y = currentY;
            
            // Draw cell border
            doc.strokeColor(colors.gray)
               .lineWidth(0.5)
               .rect(x, y, colWidth, rowHeight)
               .stroke();
            
            // Draw cell content
            if (isHeader) {
                doc.font('Helvetica-Bold')
                   .fontSize(9)
                   .fillColor(colors.navy);
            } else {
                doc.font('Helvetica')
                   .fontSize(8)
                   .fillColor(colors.black);
            }
            
            // Text with wrapping
            doc.text(cell, x + cellPadding, y + cellPadding, {
                width: colWidth - (cellPadding * 2),
                align: 'left',
                lineBreak: true
            });
        });
        
        // Move to next row
        currentY += rowHeight;
    });
    
    // Reset position after table and restore defaults
    doc.x = doc.page.margins.left;
    doc.y = currentY;
    doc.font('Helvetica').fontSize(10).fillColor(colors.black);
}

/**
 * Renders a line with inline markdown formatting (bold, italic, code)
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} line - Line of text
 * @param {Object} colors - Color palette
 * @param {number} indent - Indentation in points
 */
function renderFormattedLine(doc, line, colors, indent = 0) {
    // Parse inline formatting: **bold**, *italic*, `code`
    const segments = [];
    let currentText = '';
    let i = 0;
    
    while (i < line.length) {
        // Check for bold **text**
        if (line.substring(i, i + 2) === '**') {
            if (currentText) {
                segments.push({ text: currentText, format: 'normal' });
                currentText = '';
            }
            i += 2;
            let boldText = '';
            while (i < line.length && line.substring(i, i + 2) !== '**') {
                boldText += line[i];
                i++;
            }
            if (line.substring(i, i + 2) === '**') {
                segments.push({ text: boldText, format: 'bold' });
                i += 2;
            } else {
                segments.push({ text: '**' + boldText, format: 'normal' });
            }
        }
        // Check for italic *text*
        else if (line[i] === '*' && line[i + 1] !== '*') {
            if (currentText) {
                segments.push({ text: currentText, format: 'normal' });
                currentText = '';
            }
            i++;
            let italicText = '';
            while (i < line.length && line[i] !== '*') {
                italicText += line[i];
                i++;
            }
            if (line[i] === '*') {
                segments.push({ text: italicText, format: 'italic' });
                i++;
            } else {
                segments.push({ text: '*' + italicText, format: 'normal' });
            }
        }
        // Check for code `text`
        else if (line[i] === '`') {
            if (currentText) {
                segments.push({ text: currentText, format: 'normal' });
                currentText = '';
            }
            i++;
            let codeText = '';
            while (i < line.length && line[i] !== '`') {
                codeText += line[i];
                i++;
            }
            if (line[i] === '`') {
                segments.push({ text: codeText, format: 'code' });
                i++;
            } else {
                segments.push({ text: '`' + codeText, format: 'normal' });
            }
        } else {
            currentText += line[i];
            i++;
        }
    }
    
    if (currentText) {
        segments.push({ text: currentText, format: 'normal' });
    }
    
    // Render segments on same line
    segments.forEach((segment, index) => {
        switch (segment.format) {
            case 'bold':
                doc.font('Helvetica-Bold').fillColor(colors.black);
                break;
            case 'italic':
                doc.font('Helvetica-Oblique').fillColor(colors.black);
                break;
            case 'code':
                doc.font('Courier').fillColor(colors.darkBlue);
                break;
            default:
                doc.font('Helvetica').fillColor(colors.black);
        }
        
        // First segment uses indent, rest continue on same line
        if (index === 0) {
            doc.text(segment.text, { 
                continued: index < segments.length - 1,
                indent: indent
            });
        } else {
            doc.text(segment.text, { 
                continued: index < segments.length - 1
            });
        }
    });
}

module.exports = {
    renderContentToPDF,
    renderCodeBlock,
    renderCodeLine,
    renderTable,
    renderFormattedLine
};
