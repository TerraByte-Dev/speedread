/* popup.js — toolbar popup. Routes launch requests through the background,
 * which owns the inject-and-start flow on the active tab. */
'use strict';

function launch(mode) {
  browser.runtime.sendMessage({ type: 'vr:launch-active', mode }).finally(() => window.close());
}

document.getElementById('read-selection').addEventListener('click', () => launch('selection'));
document.getElementById('read-article').addEventListener('click', () => launch('article'));
