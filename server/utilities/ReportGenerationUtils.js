// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const PDFDocument = require('pdfkit');
const hljs = require('highlight.js');

/**
 * Generates a PDF from Markdown content using PDFKit
 * 
 * @param {string} markdownContent - Markdown content from LLM
 * @param {string} projectName - Project name
 * @param {string} projectVersion - Project version
 * @param {string} contextName - Context name (data flow name or project name)
 * @param {string} reportTitle - Report title
 * @returns {Promise<Buffer>} PDF buffer
 */
async function generatePDFFromMarkdown(markdownContent, projectName, projectVersion, dataFlowName, reportTitle) {
    return new Promise((resolve, reject) => {
        try {
            // Create PDF document
            const doc = new PDFDocument({
                size: 'A4',
                margins: {
                    top: 50,
                    bottom: 50,
                    left: 50,
                    right: 50
                },
                info: {
                    Title: reportTitle || 'Data Flow Report',
                    Author: 'KLC Platform',
                    Subject: `${projectName} - ${dataFlowName}`,
                    Keywords: 'data flow, report, analysis'
                }
            });

            const buffers = [];
            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => {
                const pdfBuffer = Buffer.concat(buffers);
                resolve(pdfBuffer);
            });
            doc.on('error', reject);

            // KPMG Brand Color Palette
            const colors = {
                kpmgBlue: '#00338D',      // Primary KPMG Blue
                darkNavy: '#002E5D',      // Dark Navy for subheadings
                darkGray: '#404040',      // Dark gray for body text
                mediumGray: '#666666',    // Medium gray for secondary text
                lightGray: '#CCCCCC',     // Light gray for borders
                black: '#000000'
            };

            // Parse and render Markdown to PDF (LLM controls all report structure)
            renderMarkdownToPDF(doc, markdownContent, colors);

            // Ensure we're on the last page and add footer at bottom
            const currentYear = new Date().getFullYear();
            const footerText = `© ${currentYear} KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.`;
            const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
            const footerHeight = 20;
            const footerY = doc.page.height - doc.page.margins.bottom - footerHeight;
            
            // Place footer at the bottom of the current (last) page
            doc.fontSize(6)
               .fillColor(colors.mediumGray)
               .text(footerText, 
                     doc.page.margins.left, 
                     footerY,
                     { 
                         width: pageWidth,
                         align: 'center'
                     });

            doc.end();

        } catch (error) {
            reject(error);
        }
    });
}

/**
 * Renders Markdown content to PDF with proper formatting
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} content - Clean Markdown content
 * @param {Object} colors - Color palette
 */
function renderMarkdownToPDF(doc, content, colors) {
    // Extract and mark Markdown tables before processing (pipe-delimited format)
    const tables = [];
    let tableCounter = 0;
    
    // Match markdown tables more robustly: header row + separator + body rows
    // Split content by lines first to handle tables properly
    const contentLines = content.split('\n');
    const processedLines = [];
    let inTable = false;
    let currentTable = [];
    
    for (let i = 0; i < contentLines.length; i++) {
        const line = contentLines[i].trim();
        
        // Check if line is part of a table (starts and ends with |)
        if (line.startsWith('|') && line.endsWith('|')) {
            if (!inTable) {
                inTable = true;
                currentTable = [];
            }
            currentTable.push(contentLines[i]);
        } else {
            // Not a table line
            if (inTable) {
                // End of table - save it
                tables.push(currentTable.join('\n'));
                processedLines.push(`___TABLE_${tableCounter++}___`);
                currentTable = [];
                inTable = false;
            }
            processedLines.push(contentLines[i]);
        }
    }
    
    // Handle table at end of content
    if (inTable && currentTable.length > 0) {
        tables.push(currentTable.join('\n'));
        processedLines.push(`___TABLE_${tableCounter++}___`);
    }
    
    let text = processedLines.join('\n');

    // Parse lines and render with formatting
    const lines = text.split('\n');
    let inCodeBlock = false;
    let codeBlockContent = [];
    let codeBlockLanguage = null;
    let hasSeenH2 = false; // Track if we've seen an H2 header for spacing
    let hasSeenHorizontalRule = false; // Track if we've seen a horizontal rule
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Check for table markers
        if (line.trim().startsWith('___TABLE_')) {
            const tableIndex = parseInt(line.trim().match(/___TABLE_(\d+)___/)[1]);
            if (tables[tableIndex]) {
                renderMarkdownTable(doc, tables[tableIndex], colors);
                doc.moveDown(0.5);
            }
            continue;
        }
        
        // Check for code block markers
        if (line.trim() === '```' || line.trim().startsWith('```')) {
            if (inCodeBlock) {
                // End of code block - render with preserved language
                renderCodeBlock(doc, codeBlockContent.join('\n'), colors, codeBlockLanguage);
                codeBlockContent = [];
                codeBlockLanguage = null;
                inCodeBlock = false;
                doc.moveDown(0.3);
            } else {
                // Start of code block
                inCodeBlock = true;
                const langMatch = line.trim().match(/^```(\w+)/);
                codeBlockLanguage = langMatch ? langMatch[1] : null;
                doc.moveDown(0.2);
            }
            continue;
        }
        
        // Collect code block content
        if (inCodeBlock) {
            codeBlockContent.push(line);
            continue;
        }
        
        if (!line.trim()) {
            doc.moveDown(0.2);
            continue;
        }
        
        // Check for horizontal rule (--- or *** or ___)
        if (line.trim().match(/^[-*_]{3,}$/)) {
            hasSeenHorizontalRule = true;
            doc.moveDown(0.3);
            const lineY = doc.y;
            const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
            doc.strokeColor(colors.lightGray)
               .lineWidth(1)
               .moveTo(doc.page.margins.left, lineY)
               .lineTo(doc.page.margins.left + pageWidth, lineY)
               .stroke();
            doc.moveDown(0.5);
            continue;
        }

        // Check for headers with KPMG color hierarchy
        if (line.startsWith('#### ')) {
            doc.fontSize(11).fillColor(colors.darkNavy).font('Helvetica-Bold');
            doc.text(line.substring(5).trim(), { align: 'left' });
            doc.fontSize(10).fillColor(colors.darkGray).font('Helvetica');
            doc.moveDown(0.3);
        } else if (line.startsWith('### ')) {
            doc.fontSize(12).fillColor(colors.darkNavy).font('Helvetica-Bold');
            doc.text(line.substring(4).trim(), { align: 'left' });
            doc.fontSize(10).fillColor(colors.darkGray).font('Helvetica');
            doc.moveDown(0.35);
        } else if (line.startsWith('## ')) {
            // Add extra spacing before H2 if not the first one
            if (hasSeenH2) {
                doc.moveDown(0.5);
            }
            
            // Center first H2 if it appears before the first horizontal rule
            const alignment = (!hasSeenH2 && !hasSeenHorizontalRule) ? 'center' : 'left';
            hasSeenH2 = true;
            
            doc.fontSize(14).fillColor(colors.kpmgBlue).font('Helvetica-Bold');
            doc.text(line.substring(3).trim(), { align: alignment });
            doc.fontSize(10).fillColor(colors.darkGray).font('Helvetica');
            doc.moveDown(0.4);
        } else if (line.startsWith('# ')) {
            doc.fontSize(16).fillColor(colors.kpmgBlue).font('Helvetica-Bold');
            doc.text(line.substring(2).trim(), { align: 'center' });
            doc.fontSize(10).fillColor(colors.darkGray).font('Helvetica');
            doc.moveDown(0.5);
        } else if (line.trim().match(/^[-*]\s+/)) {
            // Markdown bullet point (- or *) - render on same line with inline formatting
            const savedX = doc.x;
            const bulletText = line.trim().substring(2); // Remove '- ' or '* '
            
            // Render bullet character and text together
            doc.font('Helvetica').fontSize(10).fillColor(colors.darkGray);
            doc.text('•  ', doc.x + 10, doc.y, { continued: true });
            
            // Now render the rest with inline formatting on the same line
            renderFormattedLine(doc, bulletText, colors, 0, true);
            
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
 * @param {string|null} specifiedLanguage - Language specified in markdown (e.g., 'sql', 'xml')
 */
function renderCodeBlock(doc, code, colors, specifiedLanguage = null) {
    // Define syntax highlighting colors (KPMG-themed)
    const syntaxColors = {
        keyword: '#00338D',      // KPMG Blue for keywords (SELECT, FROM, WHERE, etc.)
        string: '#A31515',       // Red for strings
        number: '#098658',       // Green for numbers
        comment: '#666666',      // Medium gray for comments
        function: '#795E26',     // Brown for functions
        operator: '#404040',     // Dark gray for operators
        tag: '#00338D',          // KPMG Blue for XML tags
        attribute: '#002E5D',    // Dark navy for XML attributes
        default: '#404040'       // Dark gray default
    };

    const codeIndent = 15; // Left indent for code content
    
    // Add some spacing before code block
    doc.moveDown(0.2);

    // Use specified language if provided, otherwise auto-detect
    let language = specifiedLanguage || 'plaintext';
    
    if (!specifiedLanguage) {
        // Auto-detect language only if not specified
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
    }

    try {
        if (language === 'plaintext') {
            throw new Error('Plaintext - skip highlighting');
        }

        // Highlight main code
        const highlighted = hljs.highlight(code, { language, ignoreIllegals: true });
        
        // Helper function to decode HTML entities
        const decodeHtmlEntities = (text) => {
            return text
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&quot;/g, '"')
                .replace(/&#x27;/g, "'")
                .replace(/&#39;/g, "'")
                .replace(/&amp;/g, '&');
        };

        // Parse HTML into segments with their types
        let htmlOutput = highlighted.value;
        
        const segments = [];
        
        // More robust regex that handles nested content and entities properly
        const spanRegex = /<span\s+class="hljs-([^"]+)">((?:(?!<\/span>).)*)<\/span>/gs;
        let lastIndex = 0;
        let match;
        
        // Track if we successfully parsed any segments
        let parsedAny = false;
        
        while ((match = spanRegex.exec(htmlOutput)) !== null) {
            parsedAny = true;
            
            // Add any text before this span as default
            if (match.index > lastIndex) {
                const plainText = htmlOutput.substring(lastIndex, match.index);
                // First strip all HTML tags, then decode entities
                const stripped = plainText.replace(/<[^>]*>/g, '');
                const cleaned = decodeHtmlEntities(stripped);
                if (cleaned) {
                    segments.push({ type: 'default', text: cleaned });
                }
            }
            
            // Add the highlighted segment (strip HTML, decode entities)
            const stripped = match[2].replace(/<[^>]*>/g, '');
            const cleanedText = decodeHtmlEntities(stripped);
            if (cleanedText) {
                segments.push({ type: match[1], text: cleanedText });
            }
            lastIndex = spanRegex.lastIndex;
        }
        
        // Add any remaining text
        if (lastIndex < htmlOutput.length) {
            const remaining = htmlOutput.substring(lastIndex);
            const stripped = remaining.replace(/<[^>]*>/g, '');
            const cleaned = decodeHtmlEntities(stripped);
            if (cleaned) {
                segments.push({ type: 'default', text: cleaned });
            }
        }
        
        // Safety check: If we got no segments or parsing failed, fall back to stripping all HTML
        if (segments.length === 0 || !parsedAny) {
            const stripped = htmlOutput.replace(/<[^>]*>/g, '');
            const cleaned = decodeHtmlEntities(stripped);
            segments.push({ type: 'default', text: cleaned });
        }

        // Now render line by line with proper colors
        doc.font('Courier').fontSize(8);
        
        let currentLine = [];
        
        for (const segment of segments) {
            const lines = segment.text.split('\n');
            
            for (let i = 0; i < lines.length; i++) {
                if (i > 0) {
                    // New line detected - render current line first
                    renderCodeLine(doc, currentLine, syntaxColors, codeIndent);
                    currentLine = [];
                }
                
                if (lines[i].length > 0) {
                    currentLine.push({ type: segment.type, text: lines[i] });
                }
            }
        }
        
        // Render any remaining line
        if (currentLine.length > 0) {
            renderCodeLine(doc, currentLine, syntaxColors, codeIndent);
        }
        
    } catch (error) {
        // Fallback to plain rendering if highlighting fails        
        const lines = code.split('\n');
        doc.font('Courier')
           .fontSize(8)
           .fillColor(colors.darkGray);
        
        lines.forEach(line => {
            if (line.trim()) {
                doc.text(line, { indent: codeIndent });
            } else {
                doc.moveDown(0.1);
            }
        });
    }
    
    // Add spacing after code block and restore defaults
    doc.moveDown(0.3);
    doc.font('Helvetica').fillColor(colors.darkGray).fontSize(10);
}

/**
 * Helper function to render a single line of code with multiple colored segments
 * Adds intelligent line wrapping for long lines
 */
function renderCodeLine(doc, segments, syntaxColors, indent = 15) {
    if (segments.length === 0 || segments.every(s => !s.text.trim())) {
        doc.moveDown(0.1);
        return;
    }
    
    // Calculate max width for code (A4 width minus margins and indent)
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const maxCodeWidth = pageWidth - indent - 10; // Leave some buffer
    
    // Combine segments into text to measure total width
    const fullText = segments.map(s => s.text).join('');
    doc.font('Courier').fontSize(8);
    const textWidth = doc.widthOfString(fullText);
    
    // If line fits, render normally
    if (textWidth <= maxCodeWidth) {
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
                doc.text(segment.text, { indent: indent, continued: segments.length > 1 });
            } else {
                doc.text(segment.text, { continued: index < segments.length - 1 });
            }
        });
    } else {
        // Line is too long - use PDFKit's built-in wrapping with continuation indent
        segments.forEach((segment, index) => {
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
                doc.text(segment.text, { 
                    indent: indent,
                    continued: segments.length > 1,
                    width: maxCodeWidth,
                    lineBreak: true
                });
            } else {
                doc.text(segment.text, { 
                    continued: index < segments.length - 1,
                    width: maxCodeWidth,
                    lineBreak: true
                });
            }
        });
    }
}

/**
 * Renders a Markdown table to PDF
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} tableMarkdown - Markdown table content
 * @param {Object} colors - Color palette
 */
function renderMarkdownTable(doc, tableMarkdown, colors) {
    // Parse Markdown table structure
    // Format: | col1 | col2 | col3 |
    //         |------|------|------|
    //         | val1 | val2 | val3 |
    
    const lines = tableMarkdown.trim().split('\n');
    const rows = [];
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        
        // Skip separator line (|---|---|)
        if (line.match(/^\|[\s-:|]+\|$/)) {
            continue;
        }
        
        // Parse cell data
        if (line.startsWith('|') && line.endsWith('|')) {
            const cells = line
                .slice(1, -1)  // Remove leading and trailing |
                .split('|')
                .map(cell => cell.trim());
            
            if (cells.length > 0 && cells.some(c => c.length > 0)) {
                rows.push(cells);
            }
        }
    }
    
    if (rows.length === 0) return;
    
    // Calculate column widths
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const numCols = Math.max(...rows.map(r => r.length));
    const colWidth = pageWidth / numCols;
    const cellPadding = 5;
    
    // Render table
    let currentY = doc.y;
    
    rows.forEach((row, rowIndex) => {
        const startX = doc.page.margins.left;
        
        // Calculate row height based on content
        const isHeader = rowIndex === 0;
        let maxHeight = 22; // minimum height
        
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
        if (currentY + rowHeight > doc.page.height - doc.page.margins.bottom - 30) {
            doc.addPage();
            currentY = doc.y;
        }
        
        // Render cells
        row.forEach((cell, colIndex) => {
            const x = startX + (colIndex * colWidth);
            const y = currentY;
            
            // Draw cell background for header
            if (isHeader) {
                doc.fillColor(colors.kpmgBlue)
                   .rect(x, y, colWidth, rowHeight)
                   .fill();
            }
            
            // Draw cell border
            doc.strokeColor(colors.lightGray)
               .lineWidth(0.5)
               .rect(x, y, colWidth, rowHeight)
               .stroke();
            
            // Clean markdown formatting from cell content
            let cellText = cell;
            // Strip markdown bold/italic: **text** or *text* → text
            cellText = cellText.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1');
            // Strip inline code: `text` → text
            cellText = cellText.replace(/`(.+?)`/g, '$1');
            
            // Draw cell content
            if (isHeader) {
                doc.font('Helvetica-Bold')
                   .fontSize(9)
                   .fillColor('#FFFFFF');  // White text on KPMG blue background
            } else {
                doc.font('Helvetica')
                   .fontSize(8)
                   .fillColor(colors.darkGray);
            }
            
            // Text with wrapping
            doc.text(cellText, x + cellPadding, y + cellPadding, {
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
    doc.font('Helvetica').fontSize(10).fillColor(colors.darkGray);
}

/**
 * Renders a line with inline markdown formatting (bold, italic, code)
 * 
 * @param {PDFDocument} doc - PDFKit document
 * @param {string} line - Line of text
 * @param {Object} colors - Color palette
 * @param {number} indent - Indentation in points
 * @param {boolean} startContinued - Whether this continues from previous text
 */
function renderFormattedLine(doc, line, colors, indent = 0, startContinued = false) {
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
                doc.font('Helvetica-Bold').fillColor(colors.darkGray);
                break;
            case 'italic':
                doc.font('Helvetica-Oblique').fillColor(colors.darkGray);
                break;
            case 'code':
                doc.font('Courier').fontSize(9).fillColor(colors.darkNavy);
                break;
            default:
                doc.font('Helvetica').fontSize(10).fillColor(colors.darkGray);
        }
        
        // First segment handling
        if (index === 0 && !startContinued) {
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
    
    // Reset font after inline code
    doc.font('Helvetica').fontSize(10);
}

module.exports = {
    generatePDFFromMarkdown,
    renderMarkdownToPDF,
    renderCodeBlock,
    renderCodeLine,
    renderMarkdownTable,
    renderFormattedLine
};
