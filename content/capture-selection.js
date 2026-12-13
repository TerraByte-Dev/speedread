/*
 * capture-selection.js — current selection -> structured blocks (spec §4 path).
 *
 * Walks a clone of the selected content in document order, segmenting into the
 * tokenizer's blocks: each heading (h1–h6) is its own heading block; block
 * containers (p, li, blockquote, div, …) flush a paragraph boundary; inline
 * elements (a, em, span, …) are folded into the running text so links and
 * emphasis never split or drop a word (spec §10 risk #6).
 *
 * Falls back to flat selection text when the selection sits entirely inside a
 * single block (no block element survives the clone).
 */
(function (global) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});
  const capture = (ns.capture = ns.capture || {});

  const HEADING_RE = /^H[1-6]$/;
  const BLOCK_RE =
    /^(P|LI|BLOCKQUOTE|PRE|FIGCAPTION|DIV|SECTION|ARTICLE|MAIN|ASIDE|HEADER|FOOTER|UL|OL|DL|DD|DT|TABLE|THEAD|TBODY|TR|TD|TH|FIGURE|HR|BR)$/;

  function normalize(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
  }

  function fragmentToBlocks(frag) {
    const blocks = [];
    let buffer = [];

    function flush() {
      const text = normalize(buffer.join(''));
      if (text) blocks.push({ type: 'paragraph', text });
      buffer = [];
    }

    function walk(node) {
      node.childNodes.forEach((child) => {
        if (child.nodeType === 3 /* TEXT_NODE */) {
          buffer.push(child.textContent);
          return;
        }
        if (child.nodeType !== 1 /* ELEMENT_NODE */) return;
        const tag = child.tagName;
        if (HEADING_RE.test(tag)) {
          flush();
          const text = normalize(child.textContent);
          if (text) blocks.push({ type: 'heading', level: Number(tag[1]), text });
        } else if (BLOCK_RE.test(tag)) {
          flush();
          walk(child);
          flush();
        } else {
          // inline element: keep its text inline (no word splitting)
          buffer.push(child.textContent);
        }
      });
    }

    walk(frag);
    flush();
    return blocks;
  }

  capture.selection = function selection() {
    const field = document.activeElement;
    if (field && (field.tagName === 'TEXTAREA' ||
        (field.tagName === 'INPUT' && ['text','search','url','tel'].includes(field.type)))) {
      const text = field.value.slice(field.selectionStart, field.selectionEnd);
      if (text.trim()) return { kind: 'text', text };
    }
    const sel = global.getSelection ? global.getSelection() : null;
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;

    let blocks = [];
    try {
      const frag = sel.getRangeAt(0).cloneContents();
      blocks = fragmentToBlocks(frag);
    } catch (_) {
      blocks = [];
    }
    if (blocks.length) return { kind: 'blocks', blocks };

    const text = sel.toString();
    if (!text || !text.trim()) return null;
    return { kind: 'text', text };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
