/*
 * capture-click.js — click-a-paragraph capture (spec §2).
 *
 * Enters an interactive "pick" mode: a red highlight box tracks the block
 * element under the cursor; a click captures that block (with its structure)
 * and hands back tokenizer blocks. Esc cancels. The highlight is a fixed,
 * pointer-events:none overlay so it never eats the click — the click itself is
 * caught in the capture phase and prevented from reaching the page (so picking
 * a link doesn't navigate).
 */
(function (global) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});
  const capture = (ns.capture = ns.capture || {});

  const BLOCK_RE =
    /^(P|LI|BLOCKQUOTE|PRE|FIGCAPTION|DIV|SECTION|ARTICLE|MAIN|ASIDE|TD|TH|DD|DT|H[1-6])$/;
  const LEAF_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,figcaption';

  function normalize(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
  }

  function findBlock(el) {
    let n = el;
    while (n && n !== document.body && n !== document.documentElement) {
      if (n.nodeType === 1 && BLOCK_RE.test(n.tagName) && normalize(n.textContent)) return n;
      n = n.parentElement;
    }
    return null;
  }

  function blockFor(node) {
    const tag = node.tagName.toLowerCase();
    const text = normalize(node.textContent);
    if (!text) return null;
    if (/^h[1-6]$/.test(tag)) return { type: 'heading', level: Number(tag[1]), text };
    return { type: 'paragraph', text };
  }

  function elementToBlocks(el) {
    // Leaf block -> one block; container -> all its leaf blocks in order.
    if (!el.querySelector(LEAF_SELECTOR)) {
      const b = blockFor(el);
      return b ? [b] : [];
    }
    const blocks = [];
    el.querySelectorAll(LEAF_SELECTOR).forEach((node) => {
      if (node.querySelector(LEAF_SELECTOR)) return;
      const b = blockFor(node);
      if (b) blocks.push(b);
    });
    return blocks;
  }

  capture.pickBlock = function pickBlock(cb) {
    cb = cb || {};
    let current = null;

    const hi = document.createElement('div');
    hi.style.cssText =
      'position:fixed;z-index:2147483646;pointer-events:none;display:none;' +
      'border:2px solid #e02323;background:rgba(224,35,35,0.10);border-radius:4px;' +
      'box-shadow:0 0 0 2000px rgba(0,0,0,0.04);';
    document.documentElement.appendChild(hi);

    function onMove(e) {
      const block = findBlock(e.target);
      current = block;
      if (block) {
        const r = block.getBoundingClientRect();
        hi.style.left = r.left + 'px';
        hi.style.top = r.top + 'px';
        hi.style.width = r.width + 'px';
        hi.style.height = r.height + 'px';
        hi.style.display = 'block';
      } else {
        hi.style.display = 'none';
      }
    }

    function onClick(e) {
      // Touch and keyboard activation need not fire a mousemove first.
      current = findBlock(e.target);
      if (!current) return;
      e.preventDefault();
      e.stopPropagation();
      const blocks = elementToBlocks(current);
      teardown();
      if (cb.onPick) cb.onPick(blocks);
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        teardown();
        if (cb.onCancel) cb.onCancel();
      }
    }

    function teardown() {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      if (hi.parentNode) hi.parentNode.removeChild(hi);
    }

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    return teardown;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
