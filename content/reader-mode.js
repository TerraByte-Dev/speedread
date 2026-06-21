/*
 * reader-mode.js — whole-article capture via Mozilla Readability (spec §2).
 *
 * Runs Readability on a CLONE of the live document (Readability mutates what it
 * parses, so never hand it the real one), then turns the cleaned article HTML
 * into the same structured blocks the tokenizer eats — headings keep their
 * level, everything else is a paragraph. The article title becomes an H1 so it
 * gets the heading hold.
 *
 * Depends on the global `Readability` from vendor/readability.js (loaded first).
 */
(function (global) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});
  const capture = (ns.capture = ns.capture || {});

  const BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,figcaption';

  function normalize(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
  }

  // Article HTML -> [{type,level?,text}]. Emits only leaf blocks (an element
  // that contains another block element is a wrapper — skip it) so nested
  // structures (blockquote>p, ul>li) don't double-count their text.
  function htmlToBlocks(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const blocks = [];
    const all = doc.body ? doc.body.querySelectorAll(BLOCK_SELECTOR) : [];
    all.forEach((el) => {
      if (el.querySelector(BLOCK_SELECTOR)) return; // wrapper, not a leaf
      const text = normalize(el.textContent);
      if (!text) return;
      const tag = el.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        blocks.push({ type: 'heading', level: Number(tag[1]), text });
      } else {
        blocks.push({ type: 'paragraph', text });
      }
    });
    return blocks;
  }

  capture.article = function article() {
    if (typeof Readability === 'undefined') return null;
    let parsed;
    try {
      const clone = document.cloneNode(true);
      parsed = new Readability(clone).parse();
    } catch (_) {
      return null;
    }
    if (!parsed || !parsed.content) return null;
    const blocks = htmlToBlocks(parsed.content);
    const title = normalize(parsed.title);
    if (title) blocks.unshift({ type: 'heading', level: 1, text: title });
    if (!blocks.length) return null;
    return { kind: 'blocks', blocks, title };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
