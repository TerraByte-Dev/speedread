/*
 * tokenizer.js — text/structure -> typed token stream.
 *
 * The single most important architectural choice (spec §5): we never flatten
 * text to a plain string. Every capture path (selection, click-block,
 * reader-mode, pdf) normalizes into THIS token shape, so the timing engine and
 * player are source-agnostic.
 *
 *   Token = {
 *     text, kind:'word'|'heading', headingLevel?, endsSentence, endsClause,
 *     isParagraphEnd, isLong, isNumeric
 *   }
 *
 * Pure logic, no DOM — the DOM walking lives in content/capture-*.js, which
 * produces plain {type,level,text} "blocks" and hands them here.
 *
 * Loadable as content-script global (Velocireader.tokenizer) or Node module.
 */
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const ns = (global.Velocireader = global.Velocireader || {});
  ns.tokenizer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // A word is "long" at/over this many visible characters (spec §5).
  const LONG_WORD_THRESHOLD = 12;

  // Trailing closing punctuation that can sit *after* a boundary mark: quotes,
  // brackets, parens. We look "through" these to find the real boundary.
  const CLOSERS = '"\')\\]}»”’›';
  const CC = escapeForClass(CLOSERS);
  // Order matters in boundaryOf(): ellipsis is tested before sentence because
  // "..." also ends in a period.
  const ELLIPSIS_RE = new RegExp('(?:\\u2026|\\.\\.\\.)[' + CC + ']*$');
  const SENTENCE_RE = new RegExp('[.!?。！？؟।][' + CC + '」』]*$');
  const COLON_RE = new RegExp('[:;：；؛][' + CC + ']*$');
  const COMMA_RE = new RegExp('[,、，،][' + CC + ']*$');
  const DASH_RE = new RegExp('[\\u2014\\u2013][' + CC + ']*$'); // em/en dash only

  function escapeForClass(s) {
    return s.replace(/[\\\]^-]/g, '\\$&');
  }

  // The strongest trailing syntactic boundary on a word (drives the pause).
  function boundaryOf(text) {
    if (ELLIPSIS_RE.test(text)) return 'ellipsis';
    if (SENTENCE_RE.test(text)) return 'sentence';
    if (COLON_RE.test(text)) return 'colon';
    if (COMMA_RE.test(text)) return 'comma';
    if (DASH_RE.test(text)) return 'dash';
    return '';
  }

  // Strip surrounding (leading + trailing) non-alphanumeric punctuation so
  // length / numeric tests look at the actual word, not its quotes/brackets.
  function core(text) {
    return text.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
  }

  // Function words = the grammatical glue a narrator breezes through (articles,
  // conjunctions, common prepositions, pronouns, auxiliaries/modals). Destressing
  // these makes the meaning-carrying words relatively dwell — the core of a
  // speech-like cadence. Deliberately EXCLUDES negations (not/no/never) and
  // emphatic adverbs (very/just/only) — those carry meaning.
  const FUNCTION_WORDS = new Set([
    'a', 'an', 'the',
    'and', 'or', 'but', 'nor', 'so', 'yet', 'for',
    'of', 'to', 'in', 'on', 'at', 'by', 'with', 'from', 'as', 'into', 'onto', 'than', 'that',
    'if', 'then', 'because', 'while', 'when', 'where', 'which',
    'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
    'my', 'your', 'his', 'its', 'our', 'their',
  ]);

  /**
   * Classify a single raw word into its timing-relevant flags.
   * @param {string} text  the word exactly as it will be displayed
   * @returns {{endsSentence:boolean, endsClause:boolean, isLong:boolean, isNumeric:boolean}}
   */
  function classify(text) {
    const boundary = boundaryOf(text);
    const endsSentence = boundary === 'sentence' || boundary === 'ellipsis';
    const endsClause = boundary === 'comma' || boundary === 'colon' || boundary === 'dash';
    const bare = core(text);
    const isLong = Array.from(text).length >= LONG_WORD_THRESHOLD;
    // Numeric: has a digit and no letters (e.g. "1,234", "3.14", "2026", "$5m"
    // -> "5m" has a letter so not numeric; "$5" -> numeric). Empty -> false.
    const isNumeric = bare.length > 0 && /\p{N}/u.test(bare) && !/\p{L}/u.test(bare);
    const isFunction = bare.length > 0 && FUNCTION_WORDS.has(bare.toLowerCase());
    return { boundary, endsSentence, endsClause, isLong, isNumeric, isFunction };
  }

  /**
   * Build a single word token. `overrides` may set kind/headingLevel/
   * isParagraphEnd (the structural fields the capture layer knows about).
   * @param {string} text
   * @param {object} [overrides]
   * @returns {object} Token
   */
  function makeWordToken(text, overrides) {
    const flags = classify(text);
    const token = {
      text,
      kind: 'word',
      boundary: flags.boundary, // '' | comma | colon | dash | sentence | ellipsis
      endsSentence: flags.endsSentence,
      endsClause: flags.endsClause,
      isParagraphEnd: false,
      isLong: flags.isLong,
      isNumeric: flags.isNumeric,
      isFunction: flags.isFunction,
    };
    if (overrides) {
      if (overrides.kind === 'heading') {
        token.kind = 'heading';
        token.headingLevel = clampHeadingLevel(overrides.headingLevel);
      }
      if (overrides.isParagraphEnd != null) {
        token.isParagraphEnd = !!overrides.isParagraphEnd;
      }
    }
    return token;
  }

  function clampHeadingLevel(level) {
    const n = Number(level);
    if (!Number.isFinite(n)) return 2;
    return Math.min(6, Math.max(1, Math.round(n)));
  }

  // For scripts without regular word spaces, keep punctuation on a word.
  const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}]/u;
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
  function splitWords(text) {
    if (!text) return [];
    const runs = text.split(/\s+/u).filter(Boolean);
    if (!segmenter || !unspaced.test(text)) return runs;
    return runs.flatMap(run => {
      if (!unspaced.test(run)) return run;
      const words = [];
      let prefix = '';
      for (const { segment, isWordLike } of segmenter.segment(run)) {
        if (isWordLike) {
          words.push(prefix + segment);
          prefix = '';
        } else if (!words.length || /[「『“（]/.test(segment)) prefix += segment;
        else words[words.length - 1] += segment;
      }
      if (prefix) words.push(prefix);
      return words;
    });
  }

  /**
   * Tokenize a flat string. Paragraphs are separated by blank lines
   * (\n\n+); single newlines are treated as soft spaces. The last word of
   * each paragraph gets isParagraphEnd. This is the selection / PDF path.
   * @param {string} text
   * @returns {object[]} tokens
   */
  function tokenizeString(text) {
    if (!text) return [];
    const paragraphs = String(text)
      .replace(/\r\n?/g, '\n')
      .split(/\n[ \t]*\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const blocks = paragraphs.map((p) => ({ type: 'paragraph', text: p }));
    return tokenizeBlocks(blocks);
  }

  /**
   * Tokenize structured blocks. Each block:
   *   { type: 'paragraph' | 'heading', level?: 1..6, text: string }
   * Every word of a heading becomes a 'heading' token (held longer by timing);
   * the last word of every block gets isParagraphEnd. This is the reader-mode /
   * click-block path. Source-agnostic output.
   * @param {Array<{type:string, level?:number, text:string}>} blocks
   * @returns {object[]} tokens
   */
  function tokenizeBlocks(blocks) {
    const tokens = [];
    if (!Array.isArray(blocks)) return tokens;
    for (const block of blocks) {
      if (!block || !block.text) continue;
      const isHeading = block.type === 'heading';
      const words = splitWords(block.text);
      for (let i = 0; i < words.length; i++) {
        const overrides = { isParagraphEnd: i === words.length - 1 };
        if (isHeading) {
          overrides.kind = 'heading';
          overrides.headingLevel = block.level;
        }
        tokens.push(makeWordToken(words[i], overrides));
      }
    }
    return tokens;
  }

  return {
    LONG_WORD_THRESHOLD,
    classify,
    makeWordToken,
    splitWords,
    tokenizeString,
    tokenizeBlocks,
  };
});
