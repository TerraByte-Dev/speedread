/*
 * background.js — Velocireader event background (MV3, Firefox event page).
 *
 * Ephemeral by design: registers all listeners at top level so they re-attach
 * every time the page wakes, and keeps NO live state in globals (spec §3 / MV3
 * gotcha #4). The only job here is routing a launch trigger — hotkey, context
 * menu, or popup — into the active tab: lazily inject the content scripts (once)
 * on the user gesture via activeTab, then message the tab to start.
 *
 * `browser` comes from vendor/browser-polyfill.js, loaded before this file.
 */
'use strict';

// Content scripts injected on demand, in load order. Grows as phases land.
const CONTENT_FILES = [
  'vendor/browser-polyfill.js',
  'lib/storage.js',
  'lib/orp.js',
  'lib/tokenizer.js',
  'lib/timing.js',
  'lib/player.js',
  'vendor/readability.js',
  'content/reader-mode.js',
  'content/capture-selection.js',
  'content/capture-click.js',
  'content/pdf-extract.js',
  'ui/fullscreen.js',
  'ui/widget.js',
  'content/inject.js',
];

const MENU = {
  selection: 'vr-read-selection',
  article: 'vr-read-article',
  pick: 'vr-read-pick',
};

async function setupMenus() {
  await browser.contextMenus.removeAll();
  browser.contextMenus.create({
    id: MENU.selection,
    title: 'Read selection with Velocireader',
    contexts: ['selection'],
  });
  browser.contextMenus.create({
    id: MENU.article,
    title: 'Read this page with Velocireader',
    contexts: ['page'],
  });
  browser.contextMenus.create({
    id: MENU.pick,
    title: 'Read a paragraph (click to pick)…',
    contexts: ['page'],
  });
}

async function getActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

/**
 * Inject (once) and launch in a tab. Pinging first avoids re-injecting the
 * whole bundle on every trigger — re-injection only happens if no content
 * script answers the ping.
 * @param {number} tabId
 * @param {'selection'|'article'|'pick'} mode
 */
async function launch(tabId, mode) {
  if (tabId == null) return { ok: false, stage: 'tab', error: 'no tab id' };
  let injected = true;
  try {
    await browser.tabs.sendMessage(tabId, { type: 'vr:ping' });
  } catch (_) {
    injected = false;
  }
  if (!injected) {
    if (!browser.scripting || !browser.scripting.executeScript) {
      return { ok: false, stage: 'api', error: 'browser.scripting.executeScript unavailable' };
    }
    try {
      await browser.scripting.executeScript({ target: { tabId }, files: CONTENT_FILES });
    } catch (err) {
      // Privileged pages (about:, addons.mozilla.org, view-source) refuse injection.
      const error = (err && err.message) || String(err);
      console.warn('Velocireader: cannot inject into this page —', error);
      return { ok: false, stage: 'inject', error };
    }
  }
  try {
    const result = await browser.tabs.sendMessage(tabId, { type: 'vr:launch', mode });
    return result || { ok: false, stage: 'capture' };
  } catch (err) {
    const error = (err && err.message) || String(err);
    console.warn('Velocireader: launch message failed —', error);
    return { ok: false, stage: 'launch-msg', error };
  }
}

// ---- top-level listeners (event-page safe) --------------------------------

browser.runtime.onInstalled.addListener(setupMenus);
if (browser.runtime.onStartup) browser.runtime.onStartup.addListener(setupMenus);

browser.commands.onCommand.addListener(async (command) => {
  const tab = await getActiveTab();
  if (!tab) return;
  if (command === 'launch-selection') launch(tab.id, 'selection');
  else if (command === 'launch-article') launch(tab.id, 'article');
});

browser.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab) return;
  if (info.menuItemId === MENU.selection) launch(tab.id, 'selection');
  else if (info.menuItemId === MENU.article) launch(tab.id, 'article');
  else if (info.menuItemId === MENU.pick) launch(tab.id, 'pick');
});

browser.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'vr:launch-active') {
    return getActiveTab().then((tab) => {
      if (!tab) return { ok: false, stage: 'tab', error: 'no active tab' };
      return launch(tab.id, msg.mode || 'selection');
    });
  }
  return undefined;
});
