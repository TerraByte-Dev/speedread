'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const orp = require('../lib/orp.js');
const { tokenizeString, tokenizeBlocks } = require('../lib/tokenizer.js');
const { computeSentenceStarts } = require('../lib/player.js');
require('../reader/import.js');
const imports = globalThis.Velocireader.imports;

test('ORP keeps a combining accent and a joined emoji on the focus letter', () => {
  for (const glyph of ['e\u0301','👨‍👩‍👧‍👦','🇺🇸']) {
    assert.deepEqual(orp.split('a'+glyph+'b'), {left:'a',pivot:glyph,right:'b',index:1});
  }
});

test('words in unspaced scripts keep their punctuation and sentence breaks', () => {
  const text='你好世界。明天见！';
  const tokens=tokenizeString(text);
  assert.ok(tokens.length>2);
  assert.equal(tokens.map(t => t.text).join(''),text);
  assert.equal(tokens.filter(t => t.endsSentence).length,2);
  assert.equal(tokenizeString('مرحبا، بك؟')[0].endsClause,true);
  assert.equal(tokenizeString('مرحبا، بك؟')[1].endsSentence,true);
});

test('paragraph and heading breaks are navigable without punctuation', async () => {
  const file=new File(['# A heading\n\nBody with [a link](https://example.org)\n\nLast'], 'sample.MD');
  const tokens=tokenizeBlocks(await imports.read(file));
  assert.equal(tokens[0].kind,'heading');
  assert.deepEqual(computeSentenceStarts(tokens),[0,2,6]);
  assert.equal(tokens[5].text,'link');
});

test('text imports retain paragraphs and reject unknown formats', async () => {
  const file=new File(['a\r\nb\r\n\r\nc'], 'sample.txt');
  assert.deepEqual(await imports.read(file),[{type:'paragraph',text:'a\nb'},{type:'paragraph',text:'c'}]);
  await assert.rejects(imports.read(new File(['abc'],'image.jpg')), /Choose a PDF/);
});
