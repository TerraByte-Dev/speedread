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
   * Pivot index for an actual word string. Counts code points (so surrogate
   * pairs / combined emoji don't throw the index off).
   * @param {string} word
   * @returns {number}
   */
  function pivotIndex(word) {
    if (!word) return 0;
    const chars = Array.from(word);
    return pivotIndexForLength(chars.length);
  }

  /**
   * Split a word into { left, pivot, right } around the pivot code point.
   * The pivot is always exactly one code point; left/right may be empty.
   * Splitting on code points (not UTF-16 units) keeps emoji intact.
   * @param {string} word
   * @returns {{left: string, pivot: string, right: string, index: number}}
   */
  function split(word) {
    const text = word == null ? '' : String(word);
    const chars = Array.from(text);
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
