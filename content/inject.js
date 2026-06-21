/*
 * inject.js — PHASE 0 SKELETON.
 *
 * Proves the plumbing: the background can inject us, we answer the ping, and we
 * can mount an isolated Shadow-DOM overlay over any page and tear it back down.
 * Reads hardcoded text only. Phase 1 replaces the body with the real RSVP
 * player (tokenizer -> timing -> ORP render -> full-screen surface).
 *
 * No innerHTML — nodes are built with the DOM API (lint-clean, no injection
 * surface). `browser` is native in a Firefox content script.
 */
(() => {
  'use strict';
  if (window.__velocireaderLoaded) return;
  window.__velocireaderLoaded = true;

  const HOST_ID = 'velocireader-host';
  const DEMO_TEXT =
    'Velocireader skeleton is live. This overlay is mounted in an isolated ' +
    'Shadow DOM so the page cannot style it and it cannot leak into the page. ' +
    'Press Esc to close.';

  const STYLE = `
    :host { all: initial; }
    .overlay {
      position: fixed; inset: 0;
      display: flex; align-items: center; justify-content: center;
      background: rgba(16, 18, 22, 0.96);
      font-family: system-ui, sans-serif; color: #f5f6f8;
    }
    .card { max-width: 640px; padding: 32px; text-align: center; line-height: 1.5; }
    .title { color: #e02323; font-weight: 700; letter-spacing: .04em; margin-bottom: 16px; }
    .close {
      margin-top: 24px; padding: 8px 18px; cursor: pointer;
      background: #e02323; color: #fff; border: 0; border-radius: 6px; font-size: 15px;
    }`;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  let host = null;

  function close() {
    if (host && host.parentNode) host.parentNode.removeChild(host);
    host = null;
    document.removeEventListener('keydown', onKey, true);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  function mount() {
    if (host) return;
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647;';
    const root = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = STYLE;

    const card = el('div', 'card');
    card.appendChild(el('div', 'title', 'VELOCIREADER · Phase 0'));
    card.appendChild(el('div', 'body', DEMO_TEXT));
    const closeBtn = el('button', 'close', 'Close (Esc)');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', close);
    card.appendChild(closeBtn);

    const overlay = el('div', 'overlay');
    overlay.appendChild(card);

    root.appendChild(style);
    root.appendChild(overlay);
    document.documentElement.appendChild(host);
    document.addEventListener('keydown', onKey, true);
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'vr:ping') return Promise.resolve({ ok: true });
    if (msg.type === 'vr:launch') mount();
  });
})();
