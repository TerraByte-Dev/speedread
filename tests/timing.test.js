'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const timing = require('../lib/timing.js');
const tok = require('../lib/tokenizer.js');

const W = (text, over) => tok.makeWordToken(text, over);

test('baseDuration = 60000 / wpm', () => {
  assert.equal(timing.baseDuration(250), 240);
  assert.equal(timing.baseDuration(300), 200);
  assert.equal(timing.baseDuration(0), 240); // guards bad input -> 250
});

test('plain word holds for the base duration', () => {
  assert.equal(timing.wordDuration(W('word'), { wpm: 250 }), 240);
});

test('post-word pauses scale with the base word-time, by boundary strength', () => {
  // base 240; pause = base * slots, added to the hold
  assert.equal(timing.wordDuration(W('clause,'), { wpm: 250 }), 240 + 240 * 0.4); // comma
  assert.equal(timing.wordDuration(W('list:'), { wpm: 250 }), 240 + 240 * 0.7); // colon
  assert.equal(timing.wordDuration(W('two;'), { wpm: 250 }), 240 + 240 * 0.7); // semicolon
  assert.equal(timing.wordDuration(W('aside—'), { wpm: 250 }), 240 + 240 * 0.5); // em dash
  assert.equal(timing.wordDuration(W('end.'), { wpm: 250 }), 240 + 240 * 1.0); // sentence
  assert.equal(timing.wordDuration(W('wait…'), { wpm: 250 }), 240 + 240 * 1.3); // ellipsis
});

test('heading words get a modest hold, not a per-word crawl', () => {
  const h = W('Title', { kind: 'heading', level: 2 });
  assert.equal(timing.wordDuration(h, { wpm: 250 }), 240 * 1.2);
});

test('numeric tokens get a small hold', () => {
  assert.equal(timing.wordDuration(W('2026'), { wpm: 250 }), 240 * 1.2);
});

test('holds and pauses ADD rather than stacking multiplicatively', () => {
  // a heading word that ends a sentence: base*headingHold + base*sentencePause
  const h = W('Done.', { kind: 'heading', level: 2 });
  assert.equal(timing.wordDuration(h, { wpm: 250 }), 240 * 1.2 + 240 * 1.0); // 528, not 240*1.2*1.0...
});

test('function words are destressed for a narrator cadence', () => {
  assert.equal(timing.wordDuration(W('the'), { wpm: 250 }), 240 * 0.85); // glue, faster
  assert.equal(timing.wordDuration(W('narrator'), { wpm: 250 }), 240); // content word at base
  // off at scale 1
  assert.equal(
    timing.wordDuration(W('the'), { wpm: 250, timing: { functionWordScale: 1 } }),
    240
  );
  // headings are not destressed even when the word is glue
  const h = W('the', { kind: 'heading', level: 2 });
  assert.equal(timing.wordDuration(h, { wpm: 250 }), 240 * 1.2);
});

test('long words add per-character time beyond the threshold', () => {
  const t = W('abcdefghijklmno'); // length 15, threshold 12 -> overflow 3
  assert.equal(t.isLong, true);
  assert.equal(timing.wordDuration(t, { wpm: 250 }), 240 + 3 * 12);
});

test('custom timing knobs override defaults', () => {
  const dur = timing.wordDuration(W('end.'), { wpm: 250, timing: { sentencePause: 2 } });
  assert.equal(dur, 240 + 240 * 2);
});

test('pauseSlots reads boundary, falling back to the coarse flags', () => {
  const T = timing.DEFAULT_TIMING;
  assert.equal(timing.pauseSlots({ boundary: 'sentence' }, T), 1.0);
  assert.equal(timing.pauseSlots({ boundary: 'colon' }, T), 0.7);
  assert.equal(timing.pauseSlots({ boundary: '' }, T), 0);
  // fallback for tokens without a boundary field
  assert.equal(timing.pauseSlots({ endsSentence: true }, T), 1.0);
  assert.equal(timing.pauseSlots({ endsClause: true }, T), 0.4);
});

test('rampMultiplier eases from slow to 1 over RAMP_WORDS', () => {
  assert.equal(timing.rampMultiplier(0), 2.0);
  assert.equal(timing.rampMultiplier(1), 1.8);
  assert.equal(timing.rampMultiplier(4), 1.2);
  assert.equal(timing.rampMultiplier(5), 1.0);
  assert.equal(timing.rampMultiplier(10), 1.0);
});

test('rampFactor multiplies the whole duration', () => {
  assert.equal(timing.wordDuration(W('word'), { wpm: 250, rampFactor: 2 }), 480);
});

test('a minimum frame floor keeps very high WPM legible', () => {
  assert.equal(timing.wordDuration(W('word'), { wpm: 1500 }), timing.MIN_FRAME_MS);
});

test('paragraphBeat scales with cadence but respects a floor', () => {
  assert.equal(timing.paragraphBeat(250), 216); // 240 * 0.9
  assert.equal(timing.paragraphBeat(2000), 200); // floor 200
  assert.equal(timing.paragraphBeat(250, { paragraphBeat: 500 }), 500); // override
});
