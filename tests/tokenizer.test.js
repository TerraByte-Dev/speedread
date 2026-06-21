'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tok = require('../lib/tokenizer.js');

test('classify detects sentence enders', () => {
  assert.equal(tok.classify('hello.').endsSentence, true);
  assert.equal(tok.classify('what?').endsSentence, true);
  assert.equal(tok.classify('stop!').endsSentence, true);
  assert.equal(tok.classify('wait…').endsSentence, true); // ellipsis …
  assert.equal(tok.classify('hello').endsSentence, false);
});

test('classify sees sentence punctuation through trailing quotes/brackets', () => {
  assert.equal(tok.classify('"Hi!"').endsSentence, true);
  assert.equal(tok.classify("done.'").endsSentence, true);
  assert.equal(tok.classify('(end.)').endsSentence, true);
});

test('classify detects clause enders, mutually exclusive with sentence', () => {
  assert.equal(tok.classify('however,').endsClause, true);
  assert.equal(tok.classify('however,').endsSentence, false);
  assert.equal(tok.classify('list:').endsClause, true);
  assert.equal(tok.classify('two;').endsClause, true);
  assert.equal(tok.classify('end.').endsClause, false); // sentence wins
});

test('classify reports the strongest trailing boundary', () => {
  assert.equal(tok.classify('end.').boundary, 'sentence');
  assert.equal(tok.classify('really?').boundary, 'sentence');
  assert.equal(tok.classify('wait…').boundary, 'ellipsis');
  assert.equal(tok.classify('wait...').boundary, 'ellipsis');
  assert.equal(tok.classify('list:').boundary, 'colon');
  assert.equal(tok.classify('two;').boundary, 'colon');
  assert.equal(tok.classify('however,').boundary, 'comma');
  assert.equal(tok.classify('aside—').boundary, 'dash'); // em dash
  assert.equal(tok.classify('plain').boundary, '');
  assert.equal(tok.makeWordToken('end.').boundary, 'sentence'); // carried onto the token
});

test('classify flags numeric tokens (digits, no letters)', () => {
  assert.equal(tok.classify('2026').isNumeric, true);
  assert.equal(tok.classify('1,234').isNumeric, true);
  assert.equal(tok.classify('3.14').isNumeric, true);
  assert.equal(tok.classify('$5').isNumeric, true);
  assert.equal(tok.classify('5m').isNumeric, false); // has a letter
  assert.equal(tok.classify('word').isNumeric, false);
});

test('classify flags function words (the grammatical glue)', () => {
  assert.equal(tok.classify('the').isFunction, true);
  assert.equal(tok.classify('The').isFunction, true); // case-insensitive
  assert.equal(tok.classify('of').isFunction, true);
  assert.equal(tok.classify('and,').isFunction, true); // seen through trailing punctuation
  assert.equal(tok.classify('narrator').isFunction, false);
  assert.equal(tok.classify('not').isFunction, false); // negations deliberately excluded
  assert.equal(tok.makeWordToken('the').isFunction, true);
});

test('classify flags long words at/over the threshold (12)', () => {
  assert.equal(tok.LONG_WORD_THRESHOLD, 12);
  assert.equal(tok.classify('abcdefghijk').isLong, false); // 11
  assert.equal(tok.classify('abcdefghijkl').isLong, true); // 12
  assert.equal(tok.classify('comprehension').isLong, true); // 13
});

test('tokenizeString splits words and marks paragraph ends', () => {
  const tokens = tok.tokenizeString('Hello world.\n\nNew para here');
  assert.equal(tokens.length, 5);
  assert.deepEqual(tokens.map((t) => t.text), ['Hello', 'world.', 'New', 'para', 'here']);
  assert.equal(tokens[1].isParagraphEnd, true); // "world." ends paragraph 1
  assert.equal(tokens[1].endsSentence, true);
  assert.equal(tokens[2].isParagraphEnd, false); // "New" starts paragraph 2
  assert.equal(tokens[4].isParagraphEnd, true); // "here" ends paragraph 2
});

test('tokenizeString treats single newlines as soft spaces', () => {
  const tokens = tok.tokenizeString('line one\nline two');
  assert.equal(tokens.length, 4);
  // only the very last word is a paragraph end
  assert.equal(tokens[1].isParagraphEnd, false);
  assert.equal(tokens[3].isParagraphEnd, true);
});

test('tokenizeBlocks marks heading words and levels', () => {
  const tokens = tok.tokenizeBlocks([
    { type: 'heading', level: 2, text: 'Big Title' },
    { type: 'paragraph', text: 'Body text here.' },
  ]);
  assert.equal(tokens.length, 5);
  assert.equal(tokens[0].kind, 'heading');
  assert.equal(tokens[0].headingLevel, 2);
  assert.equal(tokens[1].kind, 'heading');
  assert.equal(tokens[1].isParagraphEnd, true); // last word of heading block
  assert.equal(tokens[2].kind, 'word'); // body
  assert.equal(tokens[4].endsSentence, true);
  assert.equal(tokens[4].isParagraphEnd, true);
});

test('tokenizeBlocks clamps heading level into 1..6', () => {
  const tokens = tok.tokenizeBlocks([{ type: 'heading', level: 99, text: 'X' }]);
  assert.equal(tokens[0].headingLevel, 6);
  const t2 = tok.tokenizeBlocks([{ type: 'heading', text: 'X' }]);
  assert.equal(t2[0].headingLevel, 2); // missing -> default 2
});

test('empty / whitespace input yields no tokens', () => {
  assert.deepEqual(tok.tokenizeString(''), []);
  assert.deepEqual(tok.tokenizeString('   \n  \n '), []);
  assert.deepEqual(tok.tokenizeBlocks([]), []);
  assert.deepEqual(tok.tokenizeBlocks(null), []);
});
