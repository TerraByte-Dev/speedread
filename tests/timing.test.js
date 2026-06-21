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

test('sentence and clause enders extend the hold', () => {
  assert.equal(timing.wordDuration(W('end.'), { wpm: 250 }), 240 * 2.25);
  assert.equal(timing.wordDuration(W('clause,'), { wpm: 250 }), 240 * 1.5);
});

test('heading words are held longer', () => {
  const h = W('Title', { kind: 'heading', level: 2 });
  assert.equal(timing.wordDuration(h, { wpm: 250 }), 240 * 2.5);
});

test('numeric tokens get a small extra hold', () => {
  assert.equal(timing.wordDuration(W('2026'), { wpm: 250 }), 240 * 1.3);
});

test('long words add per-character time beyond the threshold', () => {
  const t = W('abcdefghijklmno'); // length 15, threshold 12 -> overflow 3
  assert.equal(t.isLong, true);
  assert.equal(timing.wordDuration(t, { wpm: 250 }), 240 + 3 * 12);
});

test('custom timing knobs override defaults', () => {
  const dur = timing.wordDuration(W('end.'), { wpm: 250, timing: { sentencePause: 3 } });
  assert.equal(dur, 240 * 3);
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
  // 1500 wpm -> base 40ms, below the 50ms floor
  assert.equal(timing.wordDuration(W('word'), { wpm: 1500 }), timing.MIN_FRAME_MS);
});

test('paragraphBeat scales with cadence but respects a floor', () => {
  assert.equal(timing.paragraphBeat(250), 216); // 240 * 0.9
  assert.equal(timing.paragraphBeat(2000), 200); // floor 200
  assert.equal(timing.paragraphBeat(250, { paragraphBeat: 500 }), 500); // override
});
