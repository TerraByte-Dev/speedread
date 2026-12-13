// Run after npm run build. Point PW_MODULE at a different compatible Playwright install if needed.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const { zipSync, strToU8 } = require('fflate');
const engine = process.env.ENGINE || 'chromium';
const driver = require(process.env.PW_MODULE || 'playwright-core')[engine];
const errors = [];

function archive(entries) {
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([k,v]) => [k,strToU8(v)]))));
}
function pdf() {
  const stream='BT /F1 16 Tf 50 700 Td (Reading a PDF document.) Tj ET';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'
  ];
  let text='%PDF-1.4\n', xref='xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((obj,i) => {
    xref+=String(text.length).padStart(10,'0')+' 00000 n \n';
    text+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  return Buffer.from(text+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+text.length+'\n%%EOF\n');
}

async function file(page,name,buffer,first) {
  await page.setInputFiles('#file-input',{name,buffer,mimeType:'application/octet-stream'});
  try {
    await page.waitForFunction(word => document.querySelector('#word').textContent===word,first,{timeout:6000});
  } catch (error) {
    throw Error(name+' import failed: '+(await page.textContent('#notice')).slice(0,260)+' '+error.message);
  }
}
function listen(page) {
  page.setDefaultTimeout(7000);
  page.on('pageerror',err => { errors.push(err.message.slice(0,200)); console.error(errors.at(-1)); });
}

async function web(browser,base,server) {
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const page=await context.newPage();
  listen(page);
  await page.goto(pathToFileURL(path.resolve('dist/Velocireader.html')).href);
  await page.waitForSelector('#w-1');
  assert.equal(await page.textContent('#word'),'Attention');
  await page.tap('#paste-text');
  await page.fill('#text','Antidisestablishmentarianism inspires. Another sentence. Last word.');
  await page.tap('form button');
  for (const [width,height] of [[320,640],[390,844],[680,320],[1360,900]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(140);
    const fit=await page.evaluate(() => {
      const rect=id => document.getElementById(id).getBoundingClientRect();
      return document.body.scrollWidth<=innerWidth && rect('left').left>=rect('word').left &&
        rect('right').right<=rect('word').right && Math.abs(rect('pivot').x+rect('pivot').width/2-innerWidth/2)<2;
    });
    assert.ok(fit,engine+' layout '+width);
  }
  await page.click('#next');
  assert.equal(await page.textContent('#word'),'Another');
  await page.click('#prev');
  await page.click('#w-3');
  assert.equal(await page.textContent('#word'),'sentence.');
  await page.click('#faster');
  assert.equal(await page.inputValue('#speed'),'275');
  await page.click('#theme');
  await page.click('#focus');
  await page.keyboard.press('Escape');
  await page.click('#save');
  await page.waitForSelector('#save[aria-pressed=true]');
  await page.reload();
  await page.click('#shelf');
  await page.click('.entry button:first-child');
  assert.equal(await page.textContent('#word'),'sentence.');
  assert.equal(await page.inputValue('#speed'),'275');
  await page.click('#toggle');
  await page.waitForFunction(() => document.getElementById('state').textContent==='Finished');
  await page.click('#reset');
  await page.click('#settings');
  await page.click('#landscape');
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#scene'));
  await file(page,'local.txt',Buffer.from('Local text'),'Local');
  await file(page,'head.md',Buffer.from('# Chapter\n\nStart'),'Chapter');
  await file(page,'book.epub',archive({
    'META-INF/container.xml':'<container><rootfile full-path="OPS/Book.opf"/></container>',
    'OPS/Book.opf':'<package><manifest><item id="two" href="two.xhtml"/><item id="one" href="one.xhtml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>',
    'OPS/two.xhtml':'<html><body><p>Second part</p></body></html>',
    'OPS/one.xhtml':'<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>First part</h1></body></html>'
  }),'First');
  assert.equal(await page.textContent('#w-2'),'Second');
  await file(page,'report.docx',archive({'word/document.xml':'<w:document xmlns:w="urn:word"><w:p><w:r><w:t>Word file</w:t></w:r></w:p></w:document>'}),'Word');
  await file(page,'paper.pdf',pdf(),'Reading');
  console.log(engine,'portable layout, touch, navigation, playback, library and 5 import formats passed');

  await page.goto(base);
  await page.waitForSelector('#w-1');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // Shutting down the origin checks the cache even on engines where simulated offline
  // blocks the service worker itself.
  server.close();
  server.closeAllConnections();
  await page.reload();
  await page.waitForSelector('#w-1');
  await file(page,'offline.pdf',pdf(),'Reading');
  server.listen(Number(new URL(base).port),'127.0.0.1');
  await once(server,'listening');
  console.log(engine,'offline web app passed');
  await context.close();
}

async function extension(context,origin,base) {
  const page=await context.newPage();
  listen(page);
  await page.goto(origin+'/popup/popup.html');
  await page.waitForFunction(() => document.getElementById('q-wpm-val').textContent.includes('WPM'));
  const [reader]=await Promise.all([context.waitForEvent('page'),page.click('#open-reader')]);
  listen(reader);
  await reader.waitForSelector('#w-0');
  await file(reader,'extension.pdf',pdf(),'Reading');
  await reader.click('#faster');
  await reader.goto(origin+'/options/options.html');
  await reader.waitForFunction(() => document.getElementById('f-wpm').value==='275');
  if (engine==='chromium') assert.ok(await reader.isHidden('#f-hotkey'));
  console.log(engine,'extension popup, reader, PDF, settings passed');
  await overlay(context,base,mode => reader.evaluate(mode =>
    browser.runtime.sendMessage({type:'vr:launch-active',mode}),mode));
}

async function overlay(context,base,send) {
  // Playwright keyboard events stay inside the page. Exercise the popup's actual
  // message route on a local fixture, in a test-only extension with loopback access.
  const tab=await context.newPage();
  listen(tab);
  await tab.goto(base);
  await tab.waitForSelector('#w-1');
  await tab.evaluate(() => {
    const range=document.createRange();
    range.selectNodeContents(document.querySelector('#passage'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await tab.bringToFront();
  const launch=send || (async mode => {
    await tab.evaluate(mode => {
      delete document.body.dataset.result;
      document.dispatchEvent(new Event('test-'+mode));
    },mode);
    await tab.waitForFunction(() => document.body.dataset.result);
    return JSON.parse(await tab.getAttribute('body','data-result'));
  });
  const result=await launch('selection');
  assert.ok(result?.ok,JSON.stringify(result));
  await tab.waitForSelector('#velocireader-host',{state:'attached',timeout:4000});
  await tab.locator('.vr-btn-play').click();
  assert.ok((await tab.locator('.vr-word').textContent()).trim());
  await tab.keyboard.press('f');
  await tab.waitForSelector('.vr-widget');
  await tab.keyboard.press('Escape');
  await tab.waitForSelector('#velocireader-host',{state:'detached'});
  assert.ok((await launch('pick')).ok);
  await tab.locator('#w-2').evaluate(el => el.click()); // No preceding mousemove on touch.
  await tab.waitForSelector('.vr-cell-pivot:not(:empty)');
  await tab.keyboard.press('Escape');
  await tab.waitForSelector('#velocireader-host',{state:'detached'});
  assert.ok((await launch('article')).ok);
  await tab.waitForSelector('.vr-cell-pivot:not(:empty)');
  console.log(engine,'extension selection, playback, widget, close, pick and article passed');
}

function fixture(target) {
  const fs=require('node:fs');
  const dir=path.resolve('node_modules/.cache/velocireader/test-'+target);
  fs.cpSync('dist/'+target,dir,{recursive:true});
  const manifest=JSON.parse(fs.readFileSync(dir+'/manifest.json'));
  assert.ok(!manifest.host_permissions);
  manifest.host_permissions=['http://127.0.0.1/*'];
  if (target==='firefox') {
    // Playwright cannot navigate directly to a Firefox toolbar popup.
    manifest.content_scripts=[{matches:manifest.host_permissions,js:['test-route.js'],run_at:'document_start'}];
    fs.writeFileSync(dir+'/test-route.js',`
      for (const mode of ['selection','pick','article']) document.addEventListener('test-'+mode, async () => {
        const res=await browser.runtime.sendMessage({type:'vr:launch-active',mode});
        document.body.dataset.result=JSON.stringify(res);
      });
    `);
  }
  fs.writeFileSync(dir+'/manifest.json',JSON.stringify(manifest));
  return dir;
}

async function main() {
  process.env.PORT='0';
  const server=require('../scripts/serve.js');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/';
  try {
    if (!process.env.ONLY_EXTENSION) {
      const browser=await driver.launch();
      try { await web(browser,base,server); } finally { await browser.close(); }
    }
    if (engine==='chromium') {
      const dir=fixture('chrome');
      const ctx=await driver.launchPersistentContext('',{channel:'chromium',headless:true,args:[
        '--disable-extensions-except='+dir,'--load-extension='+dir
      ]});
      try {
        const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker',{timeout:10000});
        await extension(ctx,worker.url().replace(/\/worker\.js$/,''),base);
      } finally { await ctx.close(); }
    }
    if (engine==='firefox') {
      const remote=await import('../node_modules/web-ext/lib/firefox/remote.js');
      const port=await remote.findFreeTcpPort();
      const id=require('../manifest.json').browser_specific_settings.gecko.id;
      const ctx=await driver.launchPersistentContext('',{headless:true,args:['-start-debugger-server',String(port)],
        firefoxUserPrefs:{
          'devtools.debugger.remote-enabled':true,'devtools.debugger.prompt-connection':false
        }});
      try {
        const conn=await remote.connectWithMaxRetries({port,maxRetries:40});
        try {
          await conn.installTemporaryAddon(fixture('firefox'));
          const addon=await conn.getInstalledAddon(id);
          console.log('Firefox extension loaded',addon.name,addon.warnings);
        }
        finally { conn.disconnect(); }
        await overlay(ctx,base);
      } finally { await ctx.close(); }
    }
    assert.deepEqual(errors,[]);
  } finally { server.close(); }
}
main().catch(error => { console.error(String(error.stack).slice(0,1500)); process.exitCode=1; });
