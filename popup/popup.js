/* popup.js — toolbar popup. Routes launch requests through the background,
 * which owns the inject-and-start flow on the active tab. */
'use strict';

function setStatus(msg, isErr) {
  const el = document.getElementById('vr-status');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('err', !!isErr);
}

async function launch(mode) {
  setStatus('Launching…'); // synchronous — proves the click handler fired
  try {
    const res = await browser.runtime.sendMessage({ type: 'vr:launch-active', mode });
    if (res && res.ok) {
      window.close();
      return;
    }
    setStatus('This page cannot open the reader. Use “Paste text or open a file” instead.', true);
  } catch (e) {
    setStatus('Error: ' + (e && e.message ? e.message : String(e)), true);
  }
}

document.getElementById('read-selection').addEventListener('click', () => launch('selection'));
document.getElementById('read-article').addEventListener('click', () => launch('article'));
document.getElementById('read-pick').addEventListener('click', () => launch('pick'));
document.getElementById('open-reader').addEventListener('click', () => {
  browser.tabs.create({url:browser.runtime.getURL('index.html')}).then(() => window.close());
});
document.getElementById('open-options').addEventListener('click', () => {
  browser.runtime.openOptionsPage().finally(() => window.close());
});

// Quick WPM control, backed by the shared settings store.
(async () => {
  const store = window.Velocireader && window.Velocireader.storage && window.Velocireader.storage.store;
  const slider = document.getElementById('q-wpm');
  const readout = document.getElementById('q-wpm-val');
  if (!store) {
    readout.textContent = '';
    return;
  }
  const s = await store.get();
  const commands = await browser.commands.getAll();
  document.querySelector('.vr-hint-inline').textContent =
    commands.find(cmd => cmd.name === 'launch-selection')?.shortcut || '';
  slider.value = s.targetWPM;
  readout.textContent = s.targetWPM + ' WPM';
  slider.addEventListener('input', () => {
    readout.textContent = slider.value + ' WPM';
    store.set({ targetWPM: Number(slider.value) }).catch(() => {});
  });
})();
