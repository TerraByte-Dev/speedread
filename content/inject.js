/*
 * inject.js — the content-side orchestrator (Phase 1: core RSVP).
 *
 * Mounts an isolated Shadow-DOM player over the page, wires the Player state
 * machine (lib/player.js) to an ORP 3-span word display (lib/orp.js), reads the
 * current selection, tokenizes it (lib/tokenizer.js), and flashes it on the
 * full-screen surface. Play/pause via Space or the button; Esc closes.
 *
 * Later phases enrich this same file: live WPM (2), reader mode (3), structural
 * capture (4), context strip + widget + F-toggle (5), sentence nav + scrub (7).
 *
 * Loaded after the lib/* and vendor/* scripts, so window.Velocireader.* exist.
 */
(() => {
  'use strict';
  if (window.__velocireaderReader) return; // idempotent re-injection

  // The lib/* and ui/* modules attach to `globalThis.Velocireader`; in a Firefox
  // content-script sandbox `globalThis`, `self`, and `window` are not guaranteed
  // to be the same object, so resolve the namespace from whichever holds it.
  const G = typeof globalThis !== 'undefined' ? globalThis : self;
  const VR =
    (G && G.Velocireader) ||
    (typeof self !== 'undefined' && self.Velocireader) ||
    window.Velocireader ||
    {};
  const { orp, tokenizer, timing, Player, storage, fullscreen, capture, widget } = VR;

  const CSS_URL = browser.runtime.getURL('ui/player.css');
  const FALLBACK_CSS =
    ':host{all:initial}.vr-surface{position:fixed;z-index:2147483647;color:#f5f6f8;' +
    'font-family:system-ui,sans-serif}.vr-fullscreen{inset:0;display:flex;align-items:center;' +
    'justify-content:center;background:#16181d}.vr-word{display:flex;width:100%;font-size:64px;' +
    'font-weight:600}.vr-cell-left{flex:1;text-align:right}.vr-cell-right{flex:1;text-align:left}' +
    '.vr-cell-pivot{color:#e02323;text-align:center}';

  function h(tag, opts, children) {
    const node = document.createElement(tag);
    opts = opts || {};
    if (opts.class) node.className = opts.class;
    if (opts.text != null) node.textContent = opts.text;
    if (opts.type) node.type = opts.type;
    if (opts.title) node.title = opts.title;
    if (opts.attrs) for (const k in opts.attrs) node.setAttribute(k, opts.attrs[k]);
    if (opts.on) for (const ev in opts.on) node.addEventListener(ev, opts.on[ev]);
    if (children) for (const c of children) if (c) node.appendChild(c);
    return node;
  }

  const WPM_STEP = 25; // ↑/↓ and +/- increment

  function debounce(fn, ms) {
    let t = null;
    return function (...args) {
      if (t) clearTimeout(t);
      t = setTimeout(() => fn.apply(null, args), ms);
    };
  }

  function isEditable(target) {
    if (!target) return false;
    const tag = target.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable === true
    );
  }

  async function loadSettings() {
    if (storage && storage.store) {
      try {
        return await storage.store.get();
      } catch (_) {
        /* fall through */
      }
    }
    return storage ? storage.getDefaults() : {};
  }

  function resolveTheme(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    const m = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    return m && m.matches ? 'dark' : 'light';
  }

  class Reader {
    constructor() {
      this.host = null;
      this.root = null;
      this.refs = null;
      this.player = null;
      this.settings = null;
      this.surface = 'fullscreen';
      this._toastTimer = null;
      this._cancelPick = null;
      this._onKey = this._onKey.bind(this);
      this._persistWpm = debounce((wpm) => {
        if (storage && storage.store) storage.store.set({ targetWPM: wpm }).catch(() => {});
      }, 400);
    }

    async ensureMounted() {
      if (this.host) return;
      this.settings = await loadSettings();
      this.surface = this.settings.surface || 'fullscreen';

      this.host = document.createElement('div');
      this.host.id = 'velocireader-host';
      this.root = this.host.attachShadow({ mode: 'open' });
      await this._loadStyles();
      this._buildView();
      this._createPlayer();
      this.applySettings(this.settings);
      new ResizeObserver(() => this._fitWord()).observe(this.refs.stage);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.player.pause();
      });

      if (widget && this.refs.titlebar) {
        this._teardownDrag = widget.makeDraggable(this.refs.titlebar, this.host, (pos) => {
          this.settings.widgetPosition = pos;
          if (storage && storage.store) storage.store.set({ widgetPosition: pos }).catch(() => {});
        });
      }

      // Live-apply settings changed elsewhere (options page) while open.
      if (storage && storage.store && storage.store.onChange) {
        storage.store.onChange((s) => {
          this.settings = s;
          if (this.player) this.player.updateSettings(s);
          this.applySettings(s);
          if (this.host && this.host.isConnected) this._positionHost();
        });
      }
    }

    async _loadStyles() {
      const style = document.createElement('style');
      try {
        const res = await fetch(CSS_URL);
        style.textContent = await res.text();
      } catch (_) {
        style.textContent = FALLBACK_CSS;
      }
      this.root.appendChild(style);
    }

    _buildView() {
      const left = h('span', { class: 'vr-cell-left' });
      const pivot = h('span', { class: 'vr-cell-pivot' });
      const right = h('span', { class: 'vr-cell-right' });
      const word = h('div', { class: 'vr-word' }, [left, pivot, right]);
      const ctxPrev = h('div', { class: 'vr-context vr-context-prev' });
      const ctxNext = h('div', { class: 'vr-context vr-context-next' });
      const stage = h('div', { class: 'vr-stage' }, [
        h('div', { class: 'vr-guide-top' }),
        h('div', { class: 'vr-guide-bottom' }),
        ctxPrev,
        word,
        ctxNext,
      ]);

      const progressFill = h('div', { class: 'vr-progress-fill' });
      const progress = h(
        'div',
        { class: 'vr-progress', title: 'Click to scrub', on: { click: (e) => this._scrub(e) } },
        [progressFill]
      );

      const playBtn = h('button', {
        class: 'vr-btn vr-btn-play',
        type: 'button',
        title: 'Play / pause (Space)',
        text: '▶',
        on: { click: () => this.player.toggle() },
      });
      const wpmSlider = h('input', {
        class: 'vr-wpm-slider',
        type: 'range',
        attrs: {
          min: String(Player.MIN_WPM),
          max: String(Player.MAX_WPM),
          step: '5',
          'aria-label': 'Words per minute',
        },
        on: { input: (e) => this.player.setWPM(Number(e.target.value)) },
      });
      const wpmReadout = h('div', { class: 'vr-wpm-readout' });
      const wpm = h('div', { class: 'vr-wpm' }, [wpmSlider, wpmReadout]);
      const surfaceBtn = h('button', {
        class: 'vr-btn vr-btn-surface',
        type: 'button',
        title: 'Full-screen / widget (F)',
        text: '⊞',
        on: { click: () => this.toggleSurface() },
      });
      const closeBtn = h('button', {
        class: 'vr-btn vr-btn-close',
        type: 'button',
        title: 'Close (Esc)',
        text: '✕',
        on: { click: () => this.close() },
      });
      const backBtn = h('button', {
        class: 'vr-btn vr-btn-rewind',
        type: 'button',
        title: 'Previous sentence (←)',
        text: '⟨',
        on: { click: () => this.player.prevSentence() },
      });
      const fwdBtn = h('button', {
        class: 'vr-btn vr-btn-forward',
        type: 'button',
        title: 'Next sentence (→)',
        text: '⟩',
        on: { click: () => this.player.nextSentence() },
      });
      const controls = h('div', { class: 'vr-controls' }, [
        backBtn,
        playBtn,
        fwdBtn,
        wpm,
        h('div', { class: 'vr-spacer' }),
        surfaceBtn,
        closeBtn,
      ]);

      const meta = h('div', { class: 'vr-meta' });
      const hint = h('div', { class: 'vr-hintbar' });
      hint.appendChild(
        document.createTextNode(
          'Space play/pause · ↑/↓ speed · ←/→ sentence · F window · Esc close'
        )
      );

      const titlebar = h('div', { class: 'vr-titlebar' }, [
        h('span', { class: 'vr-brand' }),
        h('div', { class: 'vr-spacer' }),
      ]);
      titlebar.firstChild.appendChild(document.createTextNode('VELOCI'));
      titlebar.firstChild.appendChild(h('span', { class: 'vr-bp', text: 'R' }));
      titlebar.firstChild.appendChild(document.createTextNode('EADER'));

      const panel = h('div', { class: 'vr-panel' }, [stage, progress, controls, meta, hint]);
      const surface = h('div', { class: 'vr-surface' }, [titlebar, panel]);
      this.root.appendChild(surface);

      this.refs = {
        surface, panel, stage, word, left, pivot, right,
        ctxPrev, ctxNext, progress, progressFill, playBtn, wpmSlider, wpmReadout, meta, titlebar,
      };
    }

    _createPlayer() {
      this.player = new Player({
        settings: this.settings,
        timing,
        onFrame: (f) => this._renderFrame(f),
        onStateChange: (s) => this._onState(s),
        onWpmChange: (wpm) => {
          this._updateWpm();
          this._persistWpm(wpm);
        },
      });
    }

    applySettings(s) {
      const el = this.refs.surface;
      const theme = resolveTheme(s.theme);
      el.classList.toggle('vr-theme-dark', theme === 'dark');
      el.classList.toggle('vr-theme-light', theme === 'light');
      el.classList.remove('vr-font-sans', 'vr-font-serif', 'vr-font-mono');
      el.classList.add('vr-font-' + (s.font || 'sans'));
      el.classList.toggle('vr-context-on', !!s.contextStrip);
      this.surface = s.surface || 'fullscreen';
      el.classList.toggle('vr-fullscreen', this.surface === 'fullscreen');
      el.classList.toggle('vr-widget', this.surface === 'widget');
      el.style.setProperty('--vr-orp', s.orpColor || '#e02323');
      el.style.setProperty('--vr-size', (s.fontSizePx || 64) + 'px');
      this._updateWpm();
      this._fitWord();
    }

    // ---- rendering --------------------------------------------------------

    _fitWord() {
      const { word, left, pivot, right, stage } = this.refs;
      if (!stage.clientWidth) return;
      word.style.fontSize = '';
      const width = 2 * Math.max(left.offsetWidth, right.offsetWidth) + pivot.offsetWidth;
      const available = stage.clientWidth - 24;
      if (width > available) {
        word.style.fontSize = parseFloat(getComputedStyle(word).fontSize) * available / width + 'px';
      }
    }

    _renderFrame(f) {
      if (f.type === 'beat') {
        this.refs.left.textContent = '';
        this.refs.pivot.textContent = '';
        this.refs.right.textContent = '';
        return;
      }
      const parts = orp.split(f.token.text);
      this.refs.left.textContent = parts.left;
      this.refs.pivot.textContent = parts.pivot;
      this.refs.right.textContent = parts.right;
      this.refs.word.classList.toggle('vr-heading', f.token.kind === 'heading');
      this.refs.word.dir = /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(f.token.text) ? 'rtl' : 'ltr';
      this._fitWord();
      this.refs.ctxPrev.textContent = f.prev || '';
      this.refs.ctxNext.textContent = f.next || '';
      // Same 0-based basis as seekToFraction (index/(total-1)) so the fill lines
      // up with where a click on the bar lands.
      const pct = f.total > 1 ? (f.index / (f.total - 1)) * 100 : 100;
      this.refs.progressFill.style.width = pct.toFixed(2) + '%';
      this.refs.meta.textContent = (f.index + 1) + ' / ' + f.total;
    }

    _onState(state) {
      this.refs.playBtn.textContent = state === 'playing' ? '⏸' : '▶';
      this.refs.playBtn.setAttribute('aria-label', state === 'playing' ? 'Pause' : 'Play');
    }

    _updateWpm() {
      if (!this.player) return;
      const w = this.player.getWPM();
      this.refs.wpmReadout.textContent = w + ' WPM';
      if (this.refs.wpmSlider) this.refs.wpmSlider.value = String(w);
    }

    toast(msg) {
      const stage = this.refs.stage;
      let t = stage.querySelector('.vr-toast');
      if (!t) {
        t = h('div', { class: 'vr-toast' });
        stage.appendChild(t);
      }
      t.textContent = msg;
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        if (t && t.parentNode) t.parentNode.removeChild(t);
      }, 2200);
    }

    // ---- lifecycle --------------------------------------------------------

    async launch(mode) {
      await this.ensureMounted();
      this.close();
      // Refresh settings each launch so option changes take effect.
      this.settings = await loadSettings();
      this.player.updateSettings(this.settings);
      this.applySettings(this.settings);

      if (mode === 'pick') {
        this._startPick();
        return;
      }

      const result = await this._capture(mode);
      this.show();
      if (result.error) {
        this.toast(result.error);
        return;
      }
      if (!result.tokens.length) {
        this.toast('Nothing readable found.');
        return;
      }
      this.player.setTokens(result.tokens);
      this.player.play();
    }

    async _capture(mode) {
      // PDF viewer: a text selection still wins; otherwise read the document.
      if (capture.isPdfViewer && capture.isPdfViewer()) {
        if (mode !== 'article') {
          const sel = capture.selection && capture.selection();
          if (sel) return { tokens: this._toTokens(sel) };
        }
        const cap = await capture.pdf();
        if (!cap || !cap.blocks.length) {
          return { error: "Couldn't read this PDF's text (try scrolling it first)." };
        }
        return { tokens: tokenizer.tokenizeBlocks(cap.blocks) };
      }

      const cap =
        mode === 'article'
          ? capture.article && capture.article()
          : capture.selection && capture.selection();
      if (!cap) {
        return {
          error:
            mode === 'article'
              ? "Couldn't extract an article here — try selecting text instead."
              : 'Select some text first, then launch.',
        };
      }
      return { tokens: this._toTokens(cap) };
    }

    _toTokens(cap) {
      return cap.kind === 'blocks'
        ? tokenizer.tokenizeBlocks(cap.blocks)
        : tokenizer.tokenizeString(cap.text);
    }

    _startPick() {
      if (!capture.pickBlock) {
        this.show();
        this.toast('Click-to-read is unavailable here.');
        return;
      }
      if (this._cancelPick) this._cancelPick();
      this._cancelPick = capture.pickBlock({
        onPick: (blocks) => {
          this._cancelPick = null;
          this.show();
          if (!blocks || !blocks.length) {
            this.toast('No readable text there.');
            return;
          }
          this.player.setTokens(tokenizer.tokenizeBlocks(blocks));
          this.player.play();
        },
        onCancel: () => {
          this._cancelPick = null;
        },
      });
    }

    show() {
      if (!this.host.isConnected) document.documentElement.appendChild(this.host);
      this._positionHost();
      // Idempotent: never stack a second keydown handler on re-launch.
      document.removeEventListener('keydown', this._onKey, true);
      document.addEventListener('keydown', this._onKey, true);
    }

    _positionHost() {
      if (!this.host) return;
      if (this.surface === 'widget') {
        if (fullscreen) fullscreen.unlockScroll();
        this.host.style.cssText = 'all: initial; position: fixed; z-index: 2147483647;';
        // Clamp the remembered position to the CURRENT viewport, so a position
        // saved on a bigger window/monitor can't strand the widget off-screen.
        const p = (this.settings && this.settings.widgetPosition) || { x: 24, y: 24 };
        const w = this.host.offsetWidth || 460;
        const hgt = this.host.offsetHeight || 220;
        const maxX = Math.max(0, (window.innerWidth || w) - w);
        const maxY = Math.max(0, (window.innerHeight || hgt) - hgt);
        this.host.style.left = Math.max(0, Math.min(maxX, p.x)) + 'px';
        this.host.style.top = Math.max(0, Math.min(maxY, p.y)) + 'px';
      } else {
        this.host.style.cssText =
          'all: initial; position: fixed; inset: 0; z-index: 2147483647;';
        if (fullscreen) fullscreen.lockScroll();
      }
    }

    _scrub(e) {
      const rect = this.refs.progress.getBoundingClientRect();
      if (!rect.width) return;
      const f = (e.clientX - rect.left) / rect.width;
      this.player.seekToFraction(f);
    }

    toggleSurface() {
      this.surface = this.surface === 'fullscreen' ? 'widget' : 'fullscreen';
      this.refs.surface.classList.toggle('vr-fullscreen', this.surface === 'fullscreen');
      this.refs.surface.classList.toggle('vr-widget', this.surface === 'widget');
      this._positionHost();
      if (storage && storage.store) storage.store.set({ surface: this.surface }).catch(() => {});
    }

    close() {
      if (this._cancelPick) {
        this._cancelPick();
        this._cancelPick = null;
      }
      if (this.player) this.player.setTokens([]);
      if (fullscreen) fullscreen.unlockScroll();
      document.removeEventListener('keydown', this._onKey, true);
      if (this.host && this.host.parentNode) this.host.parentNode.removeChild(this.host);
    }

    _onKey(e) {
      // Resolve the true target across the shadow boundary: a keydown on our
      // in-player controls is retargeted to the host at the document listener,
      // so e.target would hide a focused slider/button. Use composedPath.
      const real = (e.composedPath && e.composedPath()[0]) || e.target;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key !== 'Escape' && isEditable(real) &&
          (this.root.contains(real) || this.surface === 'widget')) return;
      if (real && real.tagName === 'BUTTON' && e.key === ' ' && real.matches(':focus-visible')) return;
      switch (e.key) {
        case ' ':
        case 'Spacebar':
          e.preventDefault();
          e.stopPropagation();
          this.player.toggle();
          break;
        case 'Escape':
          e.preventDefault();
          e.stopPropagation();
          this.close();
          break;
        case 'ArrowUp':
        case '+':
        case '=':
          e.preventDefault();
          e.stopPropagation();
          this.player.nudgeWPM(WPM_STEP);
          break;
        case 'ArrowDown':
        case '-':
        case '_':
          e.preventDefault();
          e.stopPropagation();
          this.player.nudgeWPM(-WPM_STEP);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          e.stopPropagation();
          this.player.prevSentence();
          break;
        case 'ArrowRight':
          e.preventDefault();
          e.stopPropagation();
          this.player.nextSentence();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          e.stopPropagation();
          this.toggleSurface();
          break;
        default:
          break;
      }
    }
  }

  function showFatal(err) {
    try {
      console.error('Velocireader: failed to start —', err);
    } catch (_) {
      /* ignore */
    }
    try {
      const d = document.createElement('div');
      d.style.cssText =
        'all:initial;position:fixed;left:12px;bottom:12px;z-index:2147483647;max-width:360px;' +
        'padding:11px 14px;background:#3a1212;color:#ffd7d7;font:13px/1.4 system-ui,sans-serif;' +
        'border:1px solid #7a2a2a;border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.4)';
      d.textContent = "Velocireader couldn't start on this page.";
      document.documentElement.appendChild(d);
      setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 6000);
    } catch (_) {
      /* nothing more we can do */
    }
  }

  const reader = new Reader();
  window.__velocireaderReader = reader;

  browser.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'vr:ping') return Promise.resolve({ ok: true });
    if (msg.type === 'vr:launch') {
      // Acknowledge only after capture or the paragraph picker is ready.
      return reader.launch(msg.mode).then(() => ({ ok: true })).catch((err) => {
        showFatal(err);
        return { ok: false, stage: 'capture' };
      });
    }
  });
})();
