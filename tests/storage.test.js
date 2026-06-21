'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../lib/storage.js');

function memBackend(initial) {
  const data = Object.assign({}, initial);
  return {
    _data: data,
    async get(key) {
      return key in data ? { [key]: data[key] } : {};
    },
    async set(obj) {
      Object.assign(data, obj);
    },
  };
}

test('getDefaults returns a deep clone (callers cannot mutate the canon)', () => {
  const a = storage.getDefaults();
  a.timing.clausePause = 999;
  a.targetWPM = 1;
  const b = storage.getDefaults();
  assert.equal(b.timing.clausePause, 1.5);
  assert.equal(b.targetWPM, 250);
});

test('mergeDefaults(null/garbage) returns full defaults', () => {
  assert.deepEqual(storage.mergeDefaults(null), storage.getDefaults());
  assert.deepEqual(storage.mergeDefaults(42), storage.getDefaults());
});

test('mergeDefaults overlays scalar overrides', () => {
  const s = storage.mergeDefaults({ targetWPM: 400, theme: 'dark' });
  assert.equal(s.targetWPM, 400);
  assert.equal(s.theme, 'dark');
  assert.equal(s.font, 'sans'); // untouched default
});

test('mergeDefaults merges nested objects, keeping sibling defaults', () => {
  const s = storage.mergeDefaults({ timing: { clausePause: 2 } });
  assert.equal(s.timing.clausePause, 2);
  assert.equal(s.timing.sentencePause, 2.25); // default kept
  const p = storage.mergeDefaults({ widgetPosition: { x: 100 } });
  assert.equal(p.widgetPosition.x, 100);
  assert.equal(p.widgetPosition.y, 24);
});

test('mergeDefaults drops unknown keys (schema stays stable)', () => {
  const s = storage.mergeDefaults({ bogus: 1, targetWPM: 300 });
  assert.equal('bogus' in s, false);
  assert.equal(s.targetWPM, 300);
});

test('default launch hotkey is Alt+Shift+R (resolved collision)', () => {
  assert.equal(storage.getDefaults().launchHotkey, 'Alt+Shift+R');
});

test('createStore round-trips through the backend with merged defaults', async () => {
  const backend = memBackend();
  const store = storage.createStore(backend);
  let s = await store.get();
  assert.equal(s.targetWPM, 250); // defaults when empty

  await store.set({ targetWPM: 333 });
  s = await store.get();
  assert.equal(s.targetWPM, 333);
  assert.equal(s.theme, 'auto'); // other defaults intact

  // raw blob is the whole settings object under one key
  assert.ok(backend._data[storage.STORAGE_KEY]);
  assert.equal(backend._data[storage.STORAGE_KEY].targetWPM, 333);
});

test('setTiming updates one knob without clobbering siblings', async () => {
  const store = storage.createStore(memBackend());
  await store.set({ targetWPM: 280 });
  await store.setTiming({ headingHold: 3 });
  const s = await store.get();
  assert.equal(s.timing.headingHold, 3);
  assert.equal(s.timing.clausePause, 1.5); // sibling default kept
  assert.equal(s.targetWPM, 280); // unrelated setting kept
});

test('onChange fires merged settings for our key only', () => {
  const listeners = [];
  const onChanged = {
    addListener: (fn) => listeners.push(fn),
    removeListener: (fn) => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    },
  };
  const store = storage.createStore(memBackend(), { onChanged, areaName: 'local' });
  let got = null;
  const unsub = store.onChange((s) => { got = s; });

  // unrelated key -> ignored
  listeners.forEach((fn) => fn({ other: { newValue: 1 } }, 'local'));
  assert.equal(got, null);
  // our key -> merged settings delivered
  listeners.forEach((fn) => fn({ [storage.STORAGE_KEY]: { newValue: { targetWPM: 500 } } }, 'local'));
  assert.equal(got.targetWPM, 500);
  assert.equal(got.theme, 'auto');

  unsub();
  assert.equal(listeners.length, 0);
});
