'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const orp = require('../lib/orp.js');

test('pivotIndexForLength follows the spec §4 table', () => {
  assert.equal(orp.pivotIndexForLength(1), 0);
  assert.equal(orp.pivotIndexForLength(2), 1);
  assert.equal(orp.pivotIndexForLength(5), 1);
  assert.equal(orp.pivotIndexForLength(6), 2);
  assert.equal(orp.pivotIndexForLength(9), 2);
  assert.equal(orp.pivotIndexForLength(10), 3);
  assert.equal(orp.pivotIndexForLength(13), 3);
  assert.equal(orp.pivotIndexForLength(14), 4);
  assert.equal(orp.pivotIndexForLength(40), 4);
});

test('pivotIndex on real words', () => {
  assert.equal(orp.pivotIndex('a'), 0);
  assert.equal(orp.pivotIndex('to'), 1);
  assert.equal(orp.pivotIndex('hello'), 1); // len 5
  assert.equal(orp.pivotIndex('reading'), 2); // len 7
  assert.equal(orp.pivotIndex('comprehension'), 3); // len 13
  assert.equal(orp.pivotIndex('internationalization'), 4); // len 20
  assert.equal(orp.pivotIndex(''), 0);
});

test('split cuts left | pivot | right correctly', () => {
  assert.deepEqual(orp.split('reading'), { left: 're', pivot: 'a', right: 'ding', index: 2 });
  assert.deepEqual(orp.split('a'), { left: '', pivot: 'a', right: '', index: 0 });
  assert.deepEqual(orp.split('to'), { left: 't', pivot: 'o', right: '', index: 1 });
});

test('split reassembles to the original word', () => {
  for (const w of ['x', 'on', 'word', 'Velocireader', 'antidisestablishmentarianism']) {
    const p = orp.split(w);
    assert.equal(p.left + p.pivot + p.right, w);
    assert.equal(Array.from(p.pivot).length, 1); // pivot is exactly one code point
  }
});

test('split keeps surrogate pairs intact', () => {
  const p = orp.split('\u{1F44D}ok'); // 👍ok -> code points [👍,o,k], len 3 -> index 1
  assert.equal(p.pivot, 'o');
  assert.equal(p.left, '\u{1F44D}');
  assert.equal(p.right, 'k');
});

test('split of empty word is all-empty', () => {
  assert.deepEqual(orp.split(''), { left: '', pivot: '', right: '', index: 0 });
  assert.deepEqual(orp.split(null), { left: '', pivot: '', right: '', index: 0 });
});
