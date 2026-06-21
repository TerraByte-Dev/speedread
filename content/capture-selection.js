/*
 * capture-selection.js — current selection -> capture payload.
 *
 * Phase 1: returns the selection's plain text (the tokenizer's string path
 * handles paragraph splitting on blank lines). Phase 4 upgrades this to walk
 * the Range's DOM and emit structured blocks (headings/paragraphs) so the
 * structural timing has real structure to work with — without splitting or
 * dropping words across inline tags (links, <em>, <span>).
 */
(function (global) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});
  const capture = (ns.capture = ns.capture || {});

  capture.selection = function selection() {
    const sel = global.getSelection ? global.getSelection() : null;
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const text = sel.toString();
    if (!text || !text.trim()) return null;
    return { kind: 'text', text };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
