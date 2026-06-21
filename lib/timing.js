/*
 * timing.js — typed token + WPM -> display duration (ms).
 *
 * This is the "feels good instead of nauseating" engine (spec §6). Every rule
 * reads off the typed token from tokenizer.js, which is the whole reason §5
 * insists on typed tokens. Pure logic, no DOM, no timers.
 *
 *   base = 60000 / wpm
 *   then multipliers (heading, sentence/clause, numeric) and a long-word
 *   additive, then an optional start/resume ramp.
 *
 * The persisted, user-tunable knobs (spec §8) are { clausePause, sentencePause,
 * headingHold, longWordPerChar }. The rest (numeric hold, paragraph beat, ramp
 * shape) are sensible module constants, overridable if a caller passes them.
 */
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const ns = (global.Velocireader = global.Velocireader || {});
  ns.timing = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Persisted/tunable knobs (mirror of storage defaults). Pauses are ADDED as
  // multiples of the base word-time (they scale with WPM); holds MULTIPLY it.
  const DEFAULT_TIMING = {
    commaPause: 0.4, // , (short breath)
    colonPause: 0.7, // : ; (phrase break)
    dashPause: 0.5, // — – (em/en dash)
    sentencePause: 1.0, // . ! ? (full stop)
    ellipsisPause: 1.3, // … / ... (trailing off)
    headingHold: 1.2, // heading words (the bold cue carries the rest)
    numericHold: 1.2, // numbers read slower
    functionWordScale: 0.85, // grammatical glue (the/of/and…) flashes faster; 1 = off
    longWordPerChar: 12, // +ms per char beyond the long threshold
  };

  // Non-persisted constants.
  const LONG_WORD_THRESHOLD = 12; // chars; mirrors tokenizer
  const RAMP_WORDS = 5; // ease-in length after start/resume
  const RAMP_STRENGTH = 1.0; // extra multiplier at the very first word
  const MIN_FRAME_MS = 50; // floor so very high WPM stays legible
  const PARAGRAPH_BEAT_FLOOR_MS = 200;

  function baseDuration(wpm) {
    const w = Number(wpm) > 0 ? Number(wpm) : 250;
    return 60000 / w;
  }

  function visibleLength(token) {
    return token && token.text ? Array.from(token.text).length : 0;
  }

  /**
   * Ease-in multiplier for the i-th word after a start/resume.
   *   i=0 -> 1 + strength (slowest), decreasing linearly to 1 at i=rampWords.
   * @param {number} i  words shown since the last start/resume (0-based)
   * @param {object} [opts] { rampWords, rampStrength }
   * @returns {number} >= 1
   */
  function rampMultiplier(i, opts) {
    const rampWords = (opts && opts.rampWords) || RAMP_WORDS;
    const strength = opts && opts.rampStrength != null ? opts.rampStrength : RAMP_STRENGTH;
    if (i >= rampWords || rampWords <= 0) return 1;
    return 1 + (1 - i / rampWords) * strength;
  }

  /**
   * Post-word pause for a token, in multiples of the base word-time. Reads the
   * token's strongest trailing boundary (falls back to the coarse
   * endsSentence/endsClause flags for tokens without a `boundary`).
   * @returns {number} multiple of base (0 for a plain word)
   */
  function pauseSlots(token, timing) {
    const b =
      token.boundary || (token.endsSentence ? 'sentence' : token.endsClause ? 'comma' : '');
    switch (b) {
      case 'ellipsis': return timing.ellipsisPause;
      case 'sentence': return timing.sentencePause;
      case 'colon': return timing.colonPause;
      case 'comma': return timing.commaPause;
      case 'dash': return timing.dashPause;
      default: return 0;
    }
  }

  /**
   * Duration in ms to display a single token: a word-hold (base × multiplicative
   * holds, + long-word additive) PLUS a post-word pause (base × pause slots).
   * Holds and pauses add — they don't stack multiplicatively — so e.g. a heading
   * word ending a sentence is base×headingHold + base×sentencePause, not the
   * product. Then the optional start/resume ramp scales the whole thing.
   * @param {object} token  a typed token (tokenizer.js)
   * @param {object} opts   { wpm, timing?, longWordThreshold?, rampFactor? }
   * @returns {number} ms
   */
  function wordDuration(token, opts) {
    opts = opts || {};
    const timing = Object.assign({}, DEFAULT_TIMING, opts.timing || {});
    const threshold = opts.longWordThreshold || LONG_WORD_THRESHOLD;
    const base = baseDuration(opts.wpm);

    let hold = base;
    if (token.kind === 'heading') hold *= timing.headingHold;
    else if (token.isFunction) hold *= timing.functionWordScale; // narrator breezes the glue
    if (token.isNumeric) hold *= timing.numericHold;
    if (token.isLong) {
      hold += Math.max(0, visibleLength(token) - threshold) * timing.longWordPerChar;
    }

    let dur = hold + base * pauseSlots(token, timing);
    if (opts.rampFactor && opts.rampFactor > 1) dur *= opts.rampFactor;
    return Math.max(MIN_FRAME_MS, dur);
  }

  /**
   * Length of the blank "beat" frame inserted at a paragraph break (spec §6).
   * Scales gently with cadence but never shorter than the floor.
   * @param {number} wpm
   * @param {object} [timing]
   * @returns {number} ms
   */
  function paragraphBeat(wpm, timing) {
    const override = timing && timing.paragraphBeat;
    if (override != null) return Math.max(0, override);
    return Math.max(PARAGRAPH_BEAT_FLOOR_MS, baseDuration(wpm) * 0.9);
  }

  return {
    DEFAULT_TIMING,
    LONG_WORD_THRESHOLD,
    RAMP_WORDS,
    MIN_FRAME_MS,
    baseDuration,
    visibleLength,
    rampMultiplier,
    pauseSlots,
    wordDuration,
    paragraphBeat,
  };
});
