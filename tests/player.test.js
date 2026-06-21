'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Player, computeSentenceStarts } = require('../lib/player.js');
const timing = require('../lib/timing.js');
const tok = require('../lib/tokenizer.js');

// Deterministic fake clock: collect timers, fire them in time order on advance.
function makeClock() {
  let now = 0;
  let seq = 1;
  const timers = new Map();
  return {
    now: () => now,
    scheduler: {
      setTimeout: (cb, ms) => {
        const id = seq++;
        timers.set(id, { cb, at: now + Math.max(0, ms) });
        return id;
      },
      clearTimeout: (id) => timers.delete(id),
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) {
          if (t.at <= end && (!next || t.at < next.at)) next = { id, t };
        }
        if (!next) break;
        now = next.t.at;
        timers.delete(next.id);
        next.t.cb();
      }
      now = end;
    },
    pending: () => timers.size,
  };
}

function makePlayer(text, settings) {
  const clock = makeClock();
  const frames = [];
  const states = [];
  const player = new Player({
    tokens: tok.tokenizeString(text),
    settings: Object.assign({ targetWPM: 250, rampUp: false }, settings),
    timing,
    scheduler: clock.scheduler,
    onFrame: (f) => frames.push(Object.assign({ at: clock.now() }, f)),
    onStateChange: (s) => states.push(s),
  });
  return { clock, frames, states, player };
}

test('computeSentenceStarts finds sentence boundaries', () => {
  const tokens = tok.tokenizeString('One two. Three four. Five');
  assert.deepEqual(computeSentenceStarts(tokens), [0, 2, 4]);
});

test('play emits the first word immediately and enters playing', () => {
  const { frames, player } = makePlayer('alpha beta gamma');
  player.play();
  assert.equal(player.getState(), 'playing');
  assert.equal(frames.length, 1);
  assert.equal(frames[0].type, 'word');
  assert.equal(frames[0].index, 0);
  assert.equal(frames[0].token.text, 'alpha');
  assert.equal(frames[0].total, 3);
});

test('playback advances through all words then finishes', () => {
  const { clock, frames, player } = makePlayer('alpha beta gamma');
  player.play();
  clock.advance(100000);
  const wordIdx = frames.filter((f) => f.type === 'word').map((f) => f.index);
  assert.deepEqual(wordIdx, [0, 1, 2]);
  assert.equal(player.getState(), 'finished');
  assert.equal(player.getIndex(), 2);
});

test('pause halts emission; resume continues', () => {
  const { clock, frames, player } = makePlayer('a b c d e');
  player.play();
  clock.advance(240); // advance one plain word at 250 wpm
  const countAtPause = frames.length;
  player.pause();
  assert.equal(player.getState(), 'paused');
  assert.equal(clock.pending(), 0);
  clock.advance(100000);
  assert.equal(frames.length, countAtPause); // nothing new while paused
  player.play();
  clock.advance(100000);
  assert.equal(player.getState(), 'finished');
});

test('setWPM clamps to [MIN,MAX] and nudges', () => {
  const { player } = makePlayer('x y');
  assert.equal(player.setWPM(99999), Player.MAX_WPM);
  assert.equal(player.setWPM(1), Player.MIN_WPM);
  player.setWPM(250);
  assert.equal(player.nudgeWPM(50), 300);
  assert.equal(player.nudgeWPM(-100), 200);
});

test('nextSentence / prevSentence navigate boundaries', () => {
  const { player } = makePlayer('One two. Three four. Five six');
  // sentence starts: [0, 2, 4]
  assert.equal(player.getIndex(), 0);
  player.nextSentence();
  assert.equal(player.getIndex(), 2);
  player.nextSentence();
  assert.equal(player.getIndex(), 4);
  player.nextSentence(); // past last boundary -> end
  assert.equal(player.getIndex(), player.getTotal() - 1);

  player.seekToIndex(3); // inside 2nd sentence
  player.prevSentence(); // restart current sentence -> 2
  assert.equal(player.getIndex(), 2);
  player.prevSentence(); // already at start -> previous sentence -> 0
  assert.equal(player.getIndex(), 0);
});

test('seekToFraction maps 0..1 across the token range', () => {
  const { player } = makePlayer('a b c d e'); // 5 tokens, indices 0..4
  player.seekToFraction(0);
  assert.equal(player.getIndex(), 0);
  player.seekToFraction(0.5);
  assert.equal(player.getIndex(), 2);
  player.seekToFraction(1);
  assert.equal(player.getIndex(), 4);
});

test('a paragraph break inserts a blank beat frame', () => {
  const { clock, frames, player } = makePlayer('alpha beta\n\ngamma');
  // tokens: alpha, beta(isParagraphEnd), gamma
  player.play();
  clock.advance(100000);
  const types = frames.map((f) => f.type);
  assert.ok(types.includes('beat'), 'expected a beat frame');
  // beat sits between the paragraph-ending word and the next word
  const beatPos = types.indexOf('beat');
  assert.equal(frames[beatPos - 1].token.text, 'beta');
  assert.equal(frames[beatPos + 1].token.text, 'gamma');
});

test('ramp-up makes early words dwell longer, then settles', () => {
  const { clock, frames, player } = makePlayer('aa bb cc dd ee ff gg', { rampUp: true });
  player.play();
  clock.advance(100000);
  const ts = frames.filter((f) => f.type === 'word').map((f) => f.at);
  const d0 = ts[1] - ts[0];
  const d1 = ts[2] - ts[1];
  const dLate = ts[6] - ts[5];
  assert.ok(d0 > d1, 'first dwell longer than second');
  assert.ok(d1 > dLate, 'ramp keeps easing toward target');
  assert.equal(dLate, 240); // settled at base for 250 wpm
});

test('rampUp:false yields constant plain-word dwell', () => {
  const { clock, frames, player } = makePlayer('aa bb cc dd', { rampUp: false });
  player.play();
  clock.advance(100000);
  const ts = frames.filter((f) => f.type === 'word').map((f) => f.at);
  assert.equal(ts[1] - ts[0], 240);
  assert.equal(ts[2] - ts[1], 240);
});

test('pausing during a paragraph beat does not replay the word or double the beat', () => {
  const { clock, frames, player } = makePlayer('alpha beta\n\ngamma delta');
  // tokens: alpha, beta(paragraphEnd), gamma, delta
  player.play();
  clock.advance(240); // alpha shown -> beta shown
  clock.advance(240); // beta duration elapses -> beat frame emitted, in beat
  const betaBefore = frames.filter((f) => f.type === 'word' && f.token.text === 'beta').length;
  const beatsBefore = frames.filter((f) => f.type === 'beat').length;
  assert.equal(beatsBefore, 1, 'a beat should have fired at the paragraph break');
  player.pause();
  player.play(); // resume from the beat
  clock.advance(100000);
  const betaAfter = frames.filter((f) => f.type === 'word' && f.token.text === 'beta').length;
  const beatsAfter = frames.filter((f) => f.type === 'beat').length;
  assert.equal(betaAfter, betaBefore, 'paragraph-ending word must not replay on resume');
  assert.equal(beatsAfter, beatsBefore, 'beat must not be re-emitted on resume');
  const words = frames.filter((f) => f.type === 'word').map((f) => f.token.text);
  assert.ok(words.includes('gamma') && words.includes('delta'), 'resumes into the next paragraph');
  assert.equal(player.getState(), 'finished');
});

test('close clears the beat flag so the next play starts at the first word', () => {
  const { clock, frames, player } = makePlayer('alpha beta\n\ngamma');
  player.play();
  clock.advance(240); // -> beta
  clock.advance(240); // beta done -> beat emitted (in beat)
  player.close(); // must not leave _inBeat stuck
  frames.length = 0;
  player.play();
  assert.equal(player.getIndex(), 0);
  assert.equal(frames[0].token.text, 'alpha'); // first word, not skipped to beta
});

test('close resets to idle at index 0', () => {
  const { clock, player } = makePlayer('a b c');
  player.play();
  clock.advance(240);
  player.close();
  assert.equal(player.getState(), 'idle');
  assert.equal(player.getIndex(), 0);
});

test('empty token stream finishes immediately on play', () => {
  const { player } = makePlayer('   ');
  player.play();
  assert.equal(player.getState(), 'finished');
});
