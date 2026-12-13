/*
 * player.js — RSVP playback state machine (spec §7).
 *
 *   idle -> playing <-> paused -> finished   (close -> idle from anywhere)
 *
 * Owns the token cursor, WPM, sentence-boundary index, ramp counter, and the
 * frame scheduler. UI-agnostic: it pushes frames out through onFrame and never
 * touches the DOM. Time and the timing engine are injected, so the whole thing
 * runs under a fake clock in unit tests.
 *
 * Frames pushed to onFrame:
 *   { type:'word', token, index, total, prev, next, sentence, sentenceCount }
 *   { type:'beat', index, total }              // blank paragraph beat
 */
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const ns = (global.Velocireader = global.Velocireader || {});
  ns.Player = api.Player;
  ns.player = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STATES = { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', FINISHED: 'finished' };

  function defaultScheduler() {
    const g = typeof globalThis !== 'undefined' ? globalThis : this;
    return {
      setTimeout: g.setTimeout.bind(g),
      clearTimeout: g.clearTimeout.bind(g),
    };
  }

  function resolveTiming(injected) {
    if (injected) return injected;
    const ns = typeof globalThis !== 'undefined' ? globalThis.Velocireader : null;
    return ns && ns.timing;
  }

  class Player {
    /**
     * @param {object} [opts]
     *   @param {object[]} [opts.tokens]
     *   @param {object}   [opts.settings]  settings object (storage.js shape)
     *   @param {object}   [opts.timing]    timing module (injected for tests)
     *   @param {object}   [opts.scheduler] { setTimeout, clearTimeout }
     *   @param {Function} [opts.onFrame]
     *   @param {Function} [opts.onStateChange]
     *   @param {Function} [opts.onWpmChange]
     */
    constructor(opts) {
      opts = opts || {};
      this.timing = resolveTiming(opts.timing);
      this.scheduler = opts.scheduler || defaultScheduler();
      this.onFrame = opts.onFrame || function () {};
      this.onStateChange = opts.onStateChange || function () {};
      this.onWpmChange = opts.onWpmChange || function () {};

      this.settings = Object.assign(
        { targetWPM: 250, rampUp: true, timing: undefined },
        opts.settings || {}
      );
      this.wpm = this.settings.targetWPM || 250;

      this.tokens = [];
      this.index = 0;
      this.state = STATES.IDLE;
      this._timer = null;
      this._wordsSinceResume = 0;
      this._inBeat = false; // currently displaying a paragraph beat
      this._sentenceStarts = [0];

      if (opts.tokens) this.setTokens(opts.tokens);
    }

    /** Load a fresh token stream; resets to idle at index 0. */
    setTokens(tokens) {
      this._clearTimer();
      this.tokens = Array.isArray(tokens) ? tokens : [];
      this.index = 0;
      this._wordsSinceResume = 0;
      this._inBeat = false;
      this._sentenceStarts = computeSentenceStarts(this.tokens);
      this._setState(STATES.IDLE);
      return this;
    }

    getState() { return this.state; }
    getIndex() { return this.index; }
    getTotal() { return this.tokens.length; }
    getWPM() { return this.wpm; }
    getProgress() {
      return this.tokens.length ? this.index / this.tokens.length : 0;
    }
    isPlaying() { return this.state === STATES.PLAYING; }

    /** Start or resume. From finished, restarts from the top. */
    play() {
      if (!this.tokens.length) { this._finish(); return this; }
      if (this.state === STATES.PLAYING) return this;
      if (this.state === STATES.FINISHED) this.index = 0;
      if (this._inBeat) {
        // Paused during a paragraph beat: resume at the NEXT word instead of
        // replaying the paragraph-ender and re-emitting its beat.
        this._inBeat = false;
        if (this.index < this.tokens.length - 1) this.index++;
      }
      this._wordsSinceResume = 0; // ramp re-eases on every (re)start
      this._setState(STATES.PLAYING);
      this._tick();
      return this;
    }

    pause() {
      if (this.state !== STATES.PLAYING) return this;
      this._clearTimer();
      this._setState(STATES.PAUSED);
      return this;
    }

    toggle() {
      return this.state === STATES.PLAYING ? this.pause() : this.play();
    }

    /** Stop and reset to idle (host calls this on Esc/close). */
    close() {
      this._clearTimer();
      this.index = 0;
      this._inBeat = false;
      this._setState(STATES.IDLE);
      return this;
    }

    /**
     * Live WPM change (spec §2 priority #1). Clamped; takes effect on the next
     * frame so the current word isn't cut off. Fires onWpmChange for persistence.
     */
    setWPM(wpm) {
      const next = clamp(Math.round(wpm), Player.MIN_WPM, Player.MAX_WPM);
      if (next === this.wpm) return this.wpm;
      this.wpm = next;
      this.onWpmChange(next);
      return this.wpm;
    }

    nudgeWPM(delta) { return this.setWPM(this.wpm + delta); }

    /** Re-read settings (e.g. options changed live). Keeps current position. */
    updateSettings(settings) {
      this.settings = Object.assign({}, this.settings, settings || {});
      if (settings && typeof settings.targetWPM === 'number') {
        // Only adopt a stored WPM if the user hasn't diverged mid-read.
        this.wpm = clamp(settings.targetWPM, Player.MIN_WPM, Player.MAX_WPM);
      }
      return this;
    }

    /** Jump to an absolute token index; re-renders, eases back in if playing. */
    seekToIndex(i) {
      const idx = clamp(Math.round(i), 0, Math.max(0, this.tokens.length - 1));
      this.index = idx;
      this._wordsSinceResume = 0;
      this._inBeat = false;
      if (this.state === STATES.FINISHED) this._setState(STATES.PAUSED);
      if (this.state === STATES.PLAYING) {
        this._tick();
      } else {
        this._renderCurrent();
      }
      return this;
    }

    /** Scrub by fraction 0..1 (clickable progress bar, spec §7). */
    seekToFraction(f) {
      const frac = clamp(f, 0, 1);
      return this.seekToIndex(Math.round(frac * (this.tokens.length - 1)));
    }

    /** ← : restart current sentence, or jump to the previous one. */
    prevSentence() {
      const start = this._currentSentenceStart();
      if (this.index > start) return this.seekToIndex(start);
      const prior = lastLessThan(this._sentenceStarts, this.index);
      return this.seekToIndex(prior == null ? 0 : prior);
    }

    /** → : jump to the start of the next sentence. */
    nextSentence() {
      const nxt = firstGreaterThan(this._sentenceStarts, this.index);
      if (nxt == null) {
        // Past the last sentence boundary -> go to the end.
        return this.seekToIndex(this.tokens.length - 1);
      }
      return this.seekToIndex(nxt);
    }

    // ---- internals ------------------------------------------------------

    _currentSentenceStart() {
      return lastLessOrEqual(this._sentenceStarts, this.index);
    }

    _sentenceNumber() {
      const start = this._currentSentenceStart();
      return this._sentenceStarts.indexOf(start) + 1;
    }

    _setState(state) {
      if (this.state === state) return;
      this.state = state;
      this.onStateChange(state, this);
    }

    _clearTimer() {
      if (this._timer != null) {
        this.scheduler.clearTimeout(this._timer);
        this._timer = null;
      }
    }

    _renderCurrent() {
      if (!this.tokens.length) return;
      const i = this.index;
      const token = this.tokens[i];
      this.onFrame({
        type: 'word',
        token,
        index: i,
        total: this.tokens.length,
        prev: i > 0 ? this.tokens[i - 1].text : '',
        next: i < this.tokens.length - 1 ? this.tokens[i + 1].text : '',
        sentence: this._sentenceNumber(),
        sentenceCount: this._sentenceStarts.length,
      });
    }

    _duration(token) {
      const t = this.timing;
      const rampFactor =
        this.settings.rampUp && t.rampMultiplier
          ? t.rampMultiplier(this._wordsSinceResume)
          : 1;
      return t.wordDuration(token, {
        wpm: this.wpm,
        timing: this.settings.timing,
        rampFactor,
      });
    }

    _tick() {
      this._clearTimer();
      if (this.state !== STATES.PLAYING) return;
      if (this.index >= this.tokens.length) { this._finish(); return; }

      const token = this.tokens[this.index];
      this._inBeat = false; // we are showing a word, not a beat
      this._renderCurrent();
      const dur = this._duration(token);
      this._wordsSinceResume++;

      const isLast = this.index >= this.tokens.length - 1;
      const needsBeat = token.isParagraphEnd && !isLast;

      this._timer = this.scheduler.setTimeout(() => {
        if (this.state !== STATES.PLAYING) return;
        if (needsBeat) {
          this._inBeat = true;
          this.onFrame({ type: 'beat', index: this.index, total: this.tokens.length });
          const beat = this.timing.paragraphBeat(this.wpm, this.settings.timing);
          this._timer = this.scheduler.setTimeout(() => {
            if (this.state !== STATES.PLAYING) return;
            this._inBeat = false;
            this.index++;
            this._tick();
          }, beat);
        } else {
          this.index++;
          this._tick();
        }
      }, dur);
    }

    _finish() {
      this._clearTimer();
      if (this.tokens.length) this.index = this.tokens.length - 1;
      this._setState(STATES.FINISHED);
    }
  }

  Player.MIN_WPM = 50;
  Player.MAX_WPM = 1500;
  Player.STATES = STATES;

  // ---- pure helpers (exported for tests) --------------------------------

  function computeSentenceStarts(tokens) {
    const starts = [0];
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i].endsSentence || tokens[i].isParagraphEnd) starts.push(i + 1);
    }
    // dedupe + sort (already ascending, but guard against pathological input)
    return Array.from(new Set(starts)).sort((a, b) => a - b);
  }

  function clamp(n, lo, hi) {
    if (Number.isNaN(n)) return lo;
    return Math.min(hi, Math.max(lo, n));
  }

  function lastLessOrEqual(sorted, v) {
    let best = sorted[0];
    for (const s of sorted) { if (s <= v) best = s; else break; }
    return best;
  }
  function lastLessThan(sorted, v) {
    let best = null;
    for (const s of sorted) { if (s < v) best = s; else break; }
    return best;
  }
  function firstGreaterThan(sorted, v) {
    for (const s of sorted) { if (s > v) return s; }
    return null;
  }

  return { Player, computeSentenceStarts, clamp };
});
