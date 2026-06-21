/*
 * fullscreen.js — full-screen surface helpers.
 *
 * The full-screen reader must lock the host page's scroll while active and
 * restore it exactly on close (spec §3 gotcha #5). We save the page's prior
 * inline overflow on <html> and <body> and put it back verbatim — never assume
 * it was "visible".
 */
(function (global, factory) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});
  ns.fullscreen = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  let saved = null;

  function lockScroll() {
    if (saved) return;
    const body = document.body;
    const html = document.documentElement;
    saved = {
      body: body ? body.style.overflow : '',
      html: html ? html.style.overflow : '',
    };
    if (html) html.style.overflow = 'hidden';
    if (body) body.style.overflow = 'hidden';
  }

  function unlockScroll() {
    if (!saved) return;
    const body = document.body;
    const html = document.documentElement;
    if (html) html.style.overflow = saved.html;
    if (body) body.style.overflow = saved.body;
    saved = null;
  }

  return { lockScroll, unlockScroll };
});
