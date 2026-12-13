/*
 * storage.js — settings model + browser.storage.local wrapper.
 *
 * The whole settings object (spec §8) lives under one key so reads/writes
 * merge atomically and onChanged is easy to filter. Stored values are always
 * merged over DEFAULTS, so a partial or older stored blob still yields a
 * complete, valid settings object (new knobs get their defaults).
 *
 * The merge logic is pure and unit-tested; the I/O is a thin injectable
 * backend so tests run without a real `browser`.
 */
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const ns = (global.Velocireader = global.Velocireader || {});
  ns.storage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'vr_settings';

  // Canonical defaults — spec §8. Source of truth for the shape.
  const DEFAULTS = {
    targetWPM: 250,
    rampUp: true,
    surface: 'fullscreen', // 'fullscreen' | 'widget'
    theme: 'auto', // 'auto' | 'light' | 'dark'
    font: 'sans', // 'sans' | 'serif' | 'mono'
    fontSizePx: 64,
    orpColor: '#e02323',
    contextStrip: true,
    landscape: true,
    widgetPosition: { x: 24, y: 24 },
    timing: {
      commaPause: 0.4,
      colonPause: 0.7,
      dashPause: 0.5,
      sentencePause: 1.0,
      ellipsisPause: 1.3,
      headingHold: 1.2,
      numericHold: 1.2,
      functionWordScale: 0.85,
      longWordPerChar: 12,
    },
    launchHotkey: 'Alt+Shift+R',
  };

  function isPlainObject(v) {
    return v != null && typeof v === 'object' && !Array.isArray(v);
  }

  function getDefaults() {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }

  /**
   * Merge a stored blob over DEFAULTS. One level of nested-object merge (so
   * timing / widgetPosition keep defaults for any missing sub-key). Unknown
   * top-level keys in `stored` are dropped — schema stays stable.
   * Pure: never mutates inputs.
   * @param {object|null|undefined} stored
   * @returns {object} a complete settings object
   */
  function mergeDefaults(stored) {
    const out = getDefaults();
    if (!isPlainObject(stored)) return out;
    for (const key of Object.keys(DEFAULTS)) {
      if (!(key in stored)) continue;
      const dv = DEFAULTS[key];
      const sv = stored[key];
      if (sv === undefined) continue;
      if (isPlainObject(dv) && isPlainObject(sv)) {
        out[key] = Object.assign({}, dv, sv);
      } else if (!isPlainObject(dv)) {
        out[key] = sv;
      }
    }
    return out;
  }

  /**
   * Create a settings store over an injectable backend shaped like
   * browser.storage.local: { get(keys)->Promise<obj>, set(obj)->Promise }.
   * Optional `onChanged` shaped like browser.storage.onChanged for live updates.
   * @param {{get:Function, set:Function}} backend
   * @param {{onChanged?:object, areaName?:string}} [opts]
   */
  function createStore(backend, opts) {
    opts = opts || {};
    const areaName = opts.areaName || 'local';

    async function get() {
      const blob = await backend.get(STORAGE_KEY);
      return mergeDefaults(blob && blob[STORAGE_KEY]);
    }

    async function set(partial) {
      const current = await get();
      const next = mergeDefaults(Object.assign({}, current, partial || {}));
      await backend.set({ [STORAGE_KEY]: next });
      return next;
    }

    // Persist a single nested timing knob without clobbering siblings.
    async function setTiming(partialTiming) {
      const current = await get();
      return set({ timing: Object.assign({}, current.timing, partialTiming || {}) });
    }

    function onChange(callback) {
      if (!opts.onChanged || typeof opts.onChanged.addListener !== 'function') {
        return function noop() {};
      }
      const listener = (changes, area) => {
        if (area !== areaName) return;
        if (!changes || !changes[STORAGE_KEY]) return;
        callback(mergeDefaults(changes[STORAGE_KEY].newValue));
      };
      opts.onChanged.addListener(listener);
      return function unsubscribe() {
        opts.onChanged.removeListener(listener);
      };
    }

    return { get, set, setTiming, onChange, getDefaults };
  }

  // Default store bound to the real extension storage when `browser` exists
  // (content script / background / popup / options). Null under Node tests.
  let store = null;
  if (typeof browser !== 'undefined' && browser.storage && browser.storage.local) {
    store = createStore(browser.storage.local, {
      onChanged: browser.storage.onChanged,
      areaName: 'local',
    });
  }

  return { STORAGE_KEY, DEFAULTS, getDefaults, mergeDefaults, createStore, store };
});
