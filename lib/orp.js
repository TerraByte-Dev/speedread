/*
 * orp.js — Optimal Recognition Point (ORP) pivot math.
 *
 * Pure logic, no DOM. Given a word, decide which character is the "pivot" —
 * the letter pinned to the fixed vertical guide so the eye never has to move.
 * The UI renders the word as three flex cells (left | pivot | right); this
 * module only decides *where* to cut. See spec §4.
 *
 * Loadable two ways:
 *   - Content-script world: attaches to globalThis.Velocireader.orp
 *   - Node (tests):          module.exports = api
 */
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const ns = (global.Velocireader = global.Velocireader || {});
  ns.orp = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  function letters(word) {
    if (!segmenter || /^[\x00-\x7f]*$/.test(word)) return Array.from(word);
    return Array.from(segmenter.segment(word), (part) => part.segment);
  }

  /**
   * Pivot index by word length (spec §4 table):
   *   1 -> 0, 2-5 -> 1, 6-9 -> 2, 10-13 -> 3, 14+ -> 4
   * @param {number} len  visible length of the word (code points)
   * @returns {number} index into the code-point array
   */
  function pivotIndexForLength(len) {
    if (len <= 1) return 0;
    if (len <= 5) return 1;
    if (len <= 9) return 2;
    if (len <= 13) return 3;
    return 4;
  }

  /**
   * Pivot index in graphemes (code points on older browsers).
   * @param {string} word
   * @returns {number}
   */
  function pivotIndex(word) {
    if (!word) return 0;
    const chars = letters(word);
    return pivotIndexForLength(chars.length);
  }

  /**
   * Split around a whole visible character, including accents and joined emoji.
   * @param {string} word
   * @returns {{left: string, pivot: string, right: string, index: number}}
   */
  function split(word) {
    const text = word == null ? '' : String(word);
    const chars = letters(text);
    if (chars.length === 0) {
      return { left: '', pivot: '', right: '', index: 0 };
    }
    const i = pivotIndexForLength(chars.length);
    return {
      left: chars.slice(0, i).join(''),
      pivot: chars[i],
      right: chars.slice(i + 1).join(''),
      index: i,
    };
  }

  return { pivotIndex, pivotIndexForLength, split };
});
