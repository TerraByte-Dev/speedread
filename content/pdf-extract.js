/*
 * pdf-extract.js — read the Firefox pdf.js viewer into blocks (spec §8).
 *
 * Two paths, best-effort (reading order is positional, not semantic — single
 * column is fine, multi-column/footnotes may interleave; spec §10 risk #2):
 *   1. The pdf.js app API via Firefox's wrappedJSObject (full document, all
 *      pages, even ones not yet scrolled into view). Raced against a timeout so
 *      a stuck cross-compartment promise can never hang the launch.
 *   2. Fallback: the rendered `.textLayer` spans in the DOM (only pages that
 *      have rendered). Works in Chromium-family too, where wrappedJSObject is
 *      absent.
 * One page -> one paragraph block.
 */
(function (global) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});
  const capture = (ns.capture = ns.capture || {});

  function normalize(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
  }

  function timeout(ms, value) {
    return new Promise((resolve) => setTimeout(() => resolve(value), ms));
  }

  capture.isPdfViewer = function isPdfViewer() {
    if (document.querySelector('#viewerContainer, .pdfViewer, #viewer .page, .textLayer')) {
      return true;
    }
    try {
      return !!(global.wrappedJSObject && global.wrappedJSObject.PDFViewerApplication);
    } catch (_) {
      return false;
    }
  };

  async function extractViaApi() {
    try {
      const w = global.wrappedJSObject;
      const app = w && w.PDFViewerApplication;
      if (!app) return null;
      const pdf = app.pdfDocument;
      if (!pdf || !pdf.numPages) return null;
      const num = pdf.numPages;
      const blocks = [];
      for (let i = 1; i <= num; i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        const items = tc.items;
        const parts = [];
        const len = items.length;
        for (let k = 0; k < len; k++) {
          const it = items[k];
          if (it && typeof it.str === 'string') {
            parts.push(it.str);
            if (it.hasEOL) parts.push(' ');
          }
        }
        const text = normalize(parts.join(' '));
        if (text) blocks.push({ type: 'paragraph', text });
      }
      return blocks;
    } catch (_) {
      return null;
    }
  }

  function extractViaTextLayer() {
    const blocks = [];
    const layers = document.querySelectorAll('.textLayer');
    layers.forEach((layer) => {
      const spans = layer.querySelectorAll('span');
      const parts = [];
      spans.forEach((s) => {
        if (!s.querySelector('span')) parts.push(s.textContent); // leaf spans only
      });
      const text = normalize(parts.join(' '));
      if (text) blocks.push({ type: 'paragraph', text });
    });
    return blocks;
  }

  capture.pdf = async function pdf() {
    let blocks = await Promise.race([extractViaApi(), timeout(8000, null)]);
    if (!blocks || !blocks.length) blocks = extractViaTextLayer();
    return { kind: 'blocks', blocks: blocks || [] };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
