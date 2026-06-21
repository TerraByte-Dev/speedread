/*
 * widget.js — draggable mini-surface behavior (spec §7).
 *
 * Pointer-drag the host element by its titlebar handle, clamped to the viewport,
 * and report the resting position so inject.js can persist it. The handle lives
 * in the shadow root; move/up listen on window so the drag survives the pointer
 * leaving the small widget. Position is committed on release (not every move),
 * to avoid hammering storage.
 */
(function (global) {
  'use strict';
  const ns = (global.Velocireader = global.Velocireader || {});

  function makeDraggable(handle, host, onCommit) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;

    function onMove(e) {
      if (!dragging) return;
      const w = host.offsetWidth;
      const h = host.offsetHeight;
      let x = originX + (e.clientX - startX);
      let y = originY + (e.clientY - startY);
      x = Math.max(0, Math.min(global.innerWidth - w, x));
      y = Math.max(0, Math.min(global.innerHeight - h, y));
      host.style.left = x + 'px';
      host.style.top = y + 'px';
    }

    function onUp() {
      if (!dragging) return;
      dragging = false;
      handle.classList.remove('vr-dragging');
      global.removeEventListener('pointermove', onMove, true);
      global.removeEventListener('pointerup', onUp, true);
      const rect = host.getBoundingClientRect();
      if (onCommit) onCommit({ x: Math.round(rect.left), y: Math.round(rect.top) });
    }

    function onDown(e) {
      // primary button / touch only
      if (e.button != null && e.button !== 0) return;
      dragging = true;
      const rect = host.getBoundingClientRect();
      originX = rect.left;
      originY = rect.top;
      startX = e.clientX;
      startY = e.clientY;
      handle.classList.add('vr-dragging');
      global.addEventListener('pointermove', onMove, true);
      global.addEventListener('pointerup', onUp, true);
      e.preventDefault();
    }

    handle.addEventListener('pointerdown', onDown, true);
    return function teardown() {
      handle.removeEventListener('pointerdown', onDown, true);
      global.removeEventListener('pointermove', onMove, true);
      global.removeEventListener('pointerup', onUp, true);
    };
  }

  ns.widget = { makeDraggable };
})(typeof globalThis !== 'undefined' ? globalThis : this);
