// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Fixes a crash in the pdf-parse library when running on Node.js v25+.
 * 
 * PROBLEM:
 * pdf-parse bundles an old pdf.js (v1.10.100) whose FontLoader calls
 *   document.createElement('canvas').getContext('2d')
 * to measure fonts. Node.js has no DOM canvas, so this crashes with:
 *   TypeError: canvas.getContext is not a function
 * 
 * The crash only started in Node.js v25+ because Node added a global `navigator`
 * object. The old pdf.js checks `typeof navigator === 'undefined'` to decide
 * if fonts can be loaded synchronously. With navigator now defined, it takes
 * the browser code path that requires a canvas.
 * 
 * FIX (two layers):
 * 1. PRIMARY: Pre-load pdf.js and set PDFJS.disableFontFace = true.
 *    This prevents FontFaceObject from creating font face rules, so
 *    prepareFontLoadEvent (the crashing function) is never called.
 * 2. FALLBACK: Set up a minimal document/canvas mock on globalThis so that
 *    if any other code path reaches the canvas code, it won't crash.
 * 
 * Neither layer affects text extraction — that uses getTextContent() which
 * parses the PDF's internal text streams directly without any DOM.
 * 
 * Must be called BEFORE the first invocation of pdf-parse.
 */

let _applied = false;

function setupPdfJsCompat() {
    if (_applied) return;
    _applied = true;

    // Only needed in Node.js (non-browser) environments
    if (typeof window !== 'undefined') {
        return;
    }

    // ── Layer 1: Minimal document/canvas mock ────────────────────────────────
    // MUST run first — pdf.js's internal webpack modules resolve `document`
    // via globalThis, so the mock must exist before pdf.js is loaded.
    if (typeof globalThis.document === 'undefined') {
        globalThis.document = {
            createElement: createMockElement,
            createElementNS: createMockElement,
            documentElement: {
                getElementsByTagName: () => [{ appendChild: () => {} }]
            },
            body: {
                appendChild: () => {},
                removeChild: () => {}
            },
            fonts: null  // Keep isFontLoadingAPISupported = false
        };
    } else {
        // document exists but may lack createElement for canvas
        const origCreateElement = globalThis.document.createElement;
        globalThis.document.createElement = function (tag) {
            if (tag === 'canvas' || tag === 'style') {
                return createMockElement(tag);
            }
            if (typeof origCreateElement === 'function') {
                return origCreateElement.call(this, tag);
            }
            return createMockElement(tag);
        };
        if (!globalThis.document.body) {
            globalThis.document.body = {
                appendChild: () => {},
                removeChild: () => {}
            };
        }
    }

    // ── Layer 2: Disable font face loading in pdf.js ──────────────────────────
    // Pre-load the exact pdf.js version that pdf-parse uses and disable font faces.
    // With the document mock already in place, this require() won't crash.
    // When pdf-parse later does require('./pdf.js/v1.10.100/build/pdf.js'),
    // Node's module cache returns the same object with disableFontFace already set.
    try {
        const pdfjs = require('pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js');
        pdfjs.disableFontFace = true;
        pdfjs.disableWorker = true;
    } catch (e) {
        console.warn('[pdfJsCompat] Could not pre-configure pdf.js v1.10.100:', e.message);
    }

    // Also handle v2.0.550 in case a caller requests that version
    try {
        const pdfjs2 = require('pdf-parse/lib/pdf.js/v2.0.550/build/pdf.js');
        pdfjs2.disableFontFace = true;
        pdfjs2.disableWorker = true;
    } catch (_) {
        // v2.0.550 may not be present; ignore
    }

    // Also handle the standalone pdfjs-dist package (used by pdf-table-extractor)
    try {
        const pdfjsDist = require('pdfjs-dist/build/pdf.js');
        pdfjsDist.disableFontFace = true;
        pdfjsDist.disableWorker = true;
    } catch (_) {
        // pdfjs-dist may not be present; ignore
    }
}

/**
 * Creates a mock DOM element with minimal properties.
 */
function createMockElement(tag) {
    if (tag === 'canvas') {
        return createMockCanvas();
    }
    if (tag === 'style') {
        return {
            tagName: 'style',
            sheet: { cssRules: [], insertRule: () => 0, deleteRule: () => {} },
            appendChild: () => {},
            setAttribute: () => {}
        };
    }
    return {
        tagName: tag,
        style: {},
        textContent: '',
        appendChild: () => {},
        removeChild: () => {},
        setAttribute: () => {},
        getAttribute: () => null
    };
}

/**
 * Creates a mock canvas element with a working getContext('2d') stub.
 * Provides the minimal 2D context API that pdf.js FontLoader requires.
 */
function createMockCanvas() {
    return {
        tagName: 'canvas',
        width: 0,
        height: 0,
        style: {},
        getContext: function (contextType) {
            if (contextType === '2d') {
                return {
                    font: '',
                    fillStyle: '',
                    strokeStyle: '',
                    fillText: () => {},
                    strokeText: () => {},
                    measureText: (text) => ({ width: text ? text.length * 10 : 0 }),
                    fillRect: () => {},
                    clearRect: () => {},
                    getImageData: (x, y, w, h) => ({
                        data: new Uint8Array(w * h * 4).fill(1)
                    }),
                    putImageData: () => {},
                    drawImage: () => {},
                    save: () => {},
                    restore: () => {},
                    beginPath: () => {},
                    closePath: () => {},
                    moveTo: () => {},
                    lineTo: () => {},
                    stroke: () => {},
                    translate: () => {},
                    scale: () => {},
                    rotate: () => {},
                    arc: () => {},
                    createLinearGradient: () => ({
                        addColorStop: () => {}
                    }),
                    createRadialGradient: () => ({
                        addColorStop: () => {}
                    }),
                    createPattern: () => ({}),
                    setTransform: () => {},
                    transform: () => {},
                    clip: () => {}
                };
            }
            return null;
        },
        toDataURL: () => '',
        toBlob: (cb) => { if (cb) cb(null); }
    };
}

module.exports = { setupPdfJsCompat };