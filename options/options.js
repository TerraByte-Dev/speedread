/* options.js — full settings page. Reads/writes the one settings object via
 * lib/storage.js (browser.storage.local), live-previews appearance, and rebinds
 * the launch shortcut with browser.commands.update. */
'use strict';

(() => {
  const VR = window.Velocireader || {};
  const storage = VR.storage;
  const orp = VR.orp;
  const store = storage && storage.store;

  const $ = (sel) => document.querySelector(sel);
  let settings = storage ? storage.getDefaults() : {};

  function debounce(fn, ms) {
    let t = null;
    return (...a) => {
      if (t) clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  }

  function resolveTheme(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyPreview() {
    const box = $('#preview');
    const theme = resolveTheme(settings.theme);
    box.classList.toggle('dark', theme === 'dark');
    box.classList.toggle('light', theme === 'light');
    box.style.setProperty('--pc', settings.orpColor);
    const word = $('#pv-word');
    word.className = 'pword font-' + settings.font;
    word.style.fontSize = Math.round(settings.fontSizePx * 0.85) + 'px';
    const parts = orp.split('Velocireader');
    $('#pv-left').textContent = parts.left;
    $('#pv-pivot').textContent = parts.pivot;
    $('#pv-right').textContent = parts.right;
  }

  function populate() {
    $('#f-wpm').value = settings.targetWPM;
    $('#f-wpm-val').value = settings.targetWPM + ' WPM';
    $('#f-ramp').checked = settings.rampUp;
    $('#f-surface').value = settings.surface;
    $('#f-theme').value = settings.theme;
    $('#f-font').value = settings.font;
    $('#f-size').value = settings.fontSizePx;
    $('#f-size-val').value = settings.fontSizePx + ' px';
    $('#f-color').value = settings.orpColor;
    $('#f-context').checked = settings.contextStrip;
    $('#t-comma').value = settings.timing.commaPause;
    $('#t-colon').value = settings.timing.colonPause;
    $('#t-dash').value = settings.timing.dashPause;
    $('#t-sentence').value = settings.timing.sentencePause;
    $('#t-ellipsis').value = settings.timing.ellipsisPause;
    $('#t-heading').value = settings.timing.headingHold;
    $('#t-numeric').value = settings.timing.numericHold;
    $('#t-function').value = settings.timing.functionWordScale;
    $('#t-long').value = settings.timing.longWordPerChar;
    $('#f-hotkey').value = settings.launchHotkey;
    applyPreview();
  }

  const persistScalar = debounce((partial) => {
    if (store) store.set(partial).catch(() => {});
  }, 250);

  function setScalar(key, value) {
    settings[key] = value;
    persistScalar({ [key]: value });
  }

  const persistTiming = debounce((knob) => {
    if (store) store.setTiming(knob).catch(() => {});
  }, 250);

  function setTimingKnob(key, value) {
    settings.timing[key] = value;
    persistTiming({ [key]: value });
  }

  function status(id, msg, cls) {
    const el = $(id);
    el.textContent = msg;
    el.className = 'status' + (cls ? ' ' + cls : '');
  }

  function wire() {
    $('#f-wpm').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('#f-wpm-val').value = v + ' WPM';
      setScalar('targetWPM', v);
    });
    $('#f-ramp').addEventListener('change', (e) => setScalar('rampUp', e.target.checked));
    $('#f-surface').addEventListener('change', (e) => setScalar('surface', e.target.value));
    $('#f-theme').addEventListener('change', (e) => {
      setScalar('theme', e.target.value);
      applyPreview();
    });
    $('#f-font').addEventListener('change', (e) => {
      setScalar('font', e.target.value);
      applyPreview();
    });
    $('#f-size').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('#f-size-val').value = v + ' px';
      setScalar('fontSizePx', v);
      applyPreview();
    });
    $('#f-color').addEventListener('input', (e) => {
      setScalar('orpColor', e.target.value);
      applyPreview();
    });
    $('#btn-color-reset').addEventListener('click', () => {
      const def = storage.getDefaults().orpColor;
      $('#f-color').value = def;
      setScalar('orpColor', def);
      applyPreview();
    });
    $('#f-context').addEventListener('change', (e) => setScalar('contextStrip', e.target.checked));

    const timingMap = {
      '#t-comma': 'commaPause',
      '#t-colon': 'colonPause',
      '#t-dash': 'dashPause',
      '#t-sentence': 'sentencePause',
      '#t-ellipsis': 'ellipsisPause',
      '#t-heading': 'headingHold',
      '#t-numeric': 'numericHold',
      '#t-function': 'functionWordScale',
      '#t-long': 'longWordPerChar',
    };
    Object.keys(timingMap).forEach((sel) => {
      $(sel).addEventListener('change', (e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) setTimingKnob(timingMap[sel], v);
      });
    });

    $('#btn-hotkey').addEventListener('click', async () => {
      const val = $('#f-hotkey').value.trim();
      try {
        await browser.commands.update({ name: 'launch-selection', shortcut: val });
        await store.set({ launchHotkey: val });
        settings.launchHotkey = val;
        status('#hotkey-status', 'Shortcut saved: ' + val, 'ok');
      } catch (err) {
        status('#hotkey-status', 'Invalid shortcut. Try e.g. Alt+Shift+R. (' + (err && err.message) + ')', 'err');
      }
    });

    $('#btn-reset').addEventListener('click', async () => {
      const defaults = storage.getDefaults();
      if (store) await store.set(defaults);
      try {
        await browser.commands.update({ name: 'launch-selection', shortcut: defaults.launchHotkey });
      } catch (_) {
        /* ignore */
      }
      settings = store ? await store.get() : defaults;
      populate();
      status('#reset-status', 'Reset to defaults.', 'ok');
    });
  }

  async function init() {
    if (store) {
      try {
        settings = await store.get();
      } catch (_) {
        /* keep defaults */
      }
    }
    populate();
    wire();
  }

  init();
})();
