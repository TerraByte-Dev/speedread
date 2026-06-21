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

  // Persisted/tunable knobs (mirror of storage defaults, spec §8).
  const DEFAULT_TIMING = {
    clausePause: 1.5, // x base on , ; :
    sentencePause: 2.25, // x base on . ! ?
    headingHold: 2.5, // x base for heading words
    longWordPerChar: 12, // +ms per char beyond the long threshold
  };

  // Non-persisted constants.
  const NUMERIC_HOLD = 1.3; // x base for numeric tokens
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
   * Duration in ms to display a single token.
   * @param {object} token  a typed token (tokenizer.js)
   * @param {object} opts
   *   @param {number} opts.wpm
   *   @param {object} [opts.timing]      overrides for DEFAULT_TIMING
   *   @param {number} [opts.longWordThreshold]
   *   @param {number} [opts.rampFactor]  precomputed ramp multiplier (>=1)
   * @returns {number} ms
   */
  function wordDuration(token, opts) {
    opts = opts || {};
    const timing = Object.assign({}, DEFAULT_TIMING, opts.timing || {});
    const threshold = opts.longWordThreshold || LONG_WORD_THRESHOLD;
    const base = baseDuration(opts.wpm);

    let mult = 1;
    if (token.kind === 'heading') mult *= timing.headingHold;
    if (token.endsSentence) mult *= timing.sentencePause;
    else if (token.endsClause) mult *= timing.clausePause;
    if (token.isNumeric) mult *= timing.numericHold != null ? timing.numericHold : NUMERIC_HOLD;

    let extra = 0;
    if (token.isLong) {
      const overflow = Math.max(0, visibleLength(token) - threshold);
      extra = overflow * timing.longWordPerChar;
    }

    let dur = base * mult + extra;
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
    wordDuration,
    paragraphBeat,
  };
});
