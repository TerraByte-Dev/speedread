<!-- Hero: CRT wordmark — see docs/assets/README.md for the image-gen prompt. -->
<p align="center">
  <img src="docs/assets/velocireader-wordmark.png" alt="Velocireader" width="680" />
</p>

<p align="center">
  <strong>Read one word at a time, offline.</strong><br/>
  A speed reader for your phone, your desktop and any page in Firefox or Chrome. Your reading stays on the device.
</p>

<p align="center">
  <img alt="Offline first" src="https://img.shields.io/badge/offline-first-FF7052">
  <img alt="Web, Firefox and Chromium" src="https://img.shields.io/badge/Web%20%C2%B7%20Firefox%20%C2%B7%20Chromium-FF7052">
  <img alt="No account, no telemetry" src="https://img.shields.io/badge/no%20account%20%C2%B7%20no%20telemetry-FF7052">
  <img alt="Vanilla JS, Manifest V3" src="https://img.shields.io/badge/Vanilla%20JS%20%C2%B7%20MV3-FF7052">
</p>

<p align="center">
  <a href="#start-reading">Start reading</a> ·
  <a href="#features">Features</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <sub>brought to you by</sub><br/>
  <a href="https://github.com/TerraByte-Dev"><img src="docs/assets/terrabyte-logo.png" alt="TerraByte Solutions LLC" width="84" /></a>
</p>

---

Velocireader flashes text at you one word at a time. A highlighted letter in each word stays pinned to the same spot,
so **your eyes stop moving and only the words change**. The timing adapts to titles, punctuation, numbers and
paragraph breaks instead of ticking at a flat rate. Paste text, open a PDF, EPUB or DOCX, or launch it on a web page
from the browser toolbar.

<p align="center">
  <img src="docs/assets/screenshots/reading.gif" alt="Velocireader playing the built-in sample text at 250 words per minute" width="100%" />
  <br/><sub><b>Reading at 250 WPM</b> — the built-in sample text, captured from the portable build</sub>
</p>

> SpeedRead is the internal project name. Velocireader is the user-facing name.

## Start reading

There is no packaged download yet. Build it once with [Node.js](https://nodejs.org/) (`npm ci`, then `npm run build`
in this folder) and you get four ways to read:

| Where | How to start |
|---|---|
| Desktop, no installation | Open `dist/Velocireader.html` in a modern browser. The single file works offline. |
| Phone or browser | Double-click `Read on phone.cmd` on Windows or run `npm run preview -- --lan`. Open the displayed URL on your phone using the same trusted Wi-Fi. Close the window to stop sharing. For a permanent installable site, serve `dist/web/` over HTTPS. |
| Chrome or Edge | Enable Developer mode in the browser's extensions page, choose **Load unpacked** and select `dist/chrome/`. |
| Firefox | In `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `dist/firefox/manifest.json`. This lasts until Firefox restarts. |

`npm run preview` alone serves the web build on loopback. Offline caching in the web
build needs HTTPS or localhost and an initial online visit. The LAN preview uses HTTP.
ZIPs in `web-ext-artifacts/` are unsigned builds for testing or distribution preparation.

Try **Paste text** or **Open file**. TXT, basic Markdown, text PDFs, DOCX and
unprotected EPUB files are processed locally. Complex layouts can change reading
order. Scans require OCR first. File size is limited to 64 MB.
Tap the large word to play or pause, or a word in **Source text** to jump there.
Use the bookmark beside the title to keep a copy and your position in **Library**.
Choose **Remove** there to forget a saved text.

The extension toolbar also opens this reader, including on pages where a browser
blocks overlays. For built-in PDF viewers, save the PDF first and use **Open file**
if the browser prevents page capture.

## Why RSVP + ORP

- **RSVP** (Rapid Serial Visual Presentation) flashes one word at a time at one
  point, removing the eye jumps (saccades) and back-skips (regressions) of normal
  reading.
- **ORP** (Optimal Recognition Point) is the letter the eye fixates to recognize a
  word fastest. Velocireader pins that pivot letter — in red — to a fixed vertical
  guide, so your eye never has to move. This is the core mechanism, not decoration.
- **Honest limit:** comprehension drops as speed climbs, sharply for dense/technical
  text. RSVP shines for articles, news, and light reading; it is weak for material
  you must deeply absorb. The faint **context strip** (previous/next word) and
  **sentence rewind** exist to push back on that.

## Features

- **A stable red pivot** — select text and flash-read it with a fixed ORP letter, starting at **250 WPM**.
- **Live speed control** — ↑/↓, `+`/`-`, or the slider. Changes take effect mid-read and persist.
- **Whole-article reader mode** (Mozilla Readability) and **single-column PDF** reading in the extension.
- **Structure-aware timing** — headings held longer, clause and sentence pauses, a blank beat at paragraph breaks,
  and an optional ease-in ramp at start and resume.
- **Two surfaces in the extension** — a full-screen focus mode (default) and a small draggable widget, toggled live
  with `F`.
- **Sentence rewind** (←/→) and a **click-to-scrub** progress bar.
- **A local library** — bookmark a text to keep it and your place on this device.
- **Deep customization** — theme, font, font size, ORP color, advanced timing knobs, and a rebindable launch hotkey.
  Everything persists locally.

## Screenshots

<p align="center">
  <img src="docs/assets/screenshots/reader-light.png" alt="The web reader in the light theme, paused on a word, with the source text below" width="100%" />
  <br/><sub><b>The reader</b> — the pivot letter sits on the guide; the source text below follows along and jumps on a click</sub>
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/reader-dark.png" alt="The web reader in the dark theme" /><br/>
      <sub><b>Dark theme</b> — one click in the header</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/focus-light.png" alt="Focus mode with only the word, progress and controls" /><br/>
      <sub><b>Focus mode</b> — press <code>F</code>; everything but the word and the controls goes away</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/settings-dark.png" alt="The reading settings dialog" /><br/>
      <sub><b>Reading settings</b> — typeface, word size, focus-letter colour, ease-in and the landscape</sub>
    </td>
    <td width="50%" valign="top">
      <p align="center"><img src="docs/assets/screenshots/phone-light.png" alt="The reader on a 390-pixel-wide phone screen" width="62%" /></p>
      <sub><b>On a phone</b> — the same reader on a 390 px wide screen</sub>
    </td>
  </tr>
</table>

<sub>Every shot shows the built-in sample text in the web reader, captured from the portable build with Playwright.</sub>

## Keyboard

In the extension's player:

| Key | Action |
|-----|--------|
| `Space` | Play / pause |
| `↑` / `↓` (or `+` / `-`) | WPM up / down (persisted) |
| `←` / `→` | Jump back / forward one sentence |
| `F` | Toggle full-screen ↔ widget surface |
| `Esc` | Close |

The web reader uses the same keys, with `F` for focus mode, `R` to restart and `?` for the shortcut list.

Default launch hotkeys: **`Alt+Shift+R`** reads the selection or page, **`Alt+Shift+A`** the whole article.
In Firefox the first one is rebindable on the options page; Chrome uses `chrome://extensions/shortcuts`.
`Ctrl+Shift+R` was rejected — it is Firefox's hard-reload shortcut.

## Privacy

Reading material is processed on the device. By default only settings are saved.
The bookmark button saves extracted text in IndexedDB and a position in local
storage. There is no account, telemetry, or cross-device sync. Each browser
profile and site origin has its own library. Clearing site data or removing
the extension can remove saved items. Opening the portable file from another
path may use a different library. The web app caches its own assets for offline use.

## Architecture

Vanilla JS, no framework, tiny bundle. The extension's UI lives in a **Shadow DOM** root so the host
page's CSS can't wreck the player and ours can't leak into the page. Content scripts
are **injected lazily** by the background on a user gesture (via `activeTab` +
`scripting`) — nothing runs on pages you don't read.

```
manifest.json            MV3, gecko id, commands, permissions (the Firefox source manifest)
background.js            event background: hotkey / menu / popup -> inject + launch
index.html               the responsive web reader's page
reader/
  app.js                 web reader UI, library, keyboard, settings
  import.js              local TXT / Markdown / PDF / DOCX / EPUB import
  scene.js               the landscape behind the word
content/
  inject.js              mounts the Shadow DOM root, owns the player + surfaces
  capture-selection.js   Selection/Range -> structured blocks -> tokens
  capture-click.js       hover-highlight + click a block to read it
  reader-mode.js         Readability on a document clone -> blocks
  pdf-extract.js         pulls text from the pdf.js viewer's .textLayer
lib/
  tokenizer.js           text/structure -> typed token stream (the keystone)
  timing.js              typed token + WPM -> display duration
  orp.js                 pivot index + left|pivot|right split
  player.js              state machine: idle/playing/paused/finished
  storage.js             browser.storage.local wrapper + defaults
ui/
  player.css             scoped styles for the Shadow DOM player
  fullscreen.js          full-screen surface (scroll lock)
  widget.js              draggable mini surface (remembered position)
popup/                   toolbar popup (launch + quick controls)
options/                 full settings page
scripts/
  build.js               web, portable HTML, Firefox and Chrome targets + ZIPs
  serve.js               preview server for dist/web (loopback, or --lan)
  sw.js                  the web app's offline service worker
vendor/
  readability.js         Mozilla Readability (Apache-2.0, unmodified upstream)
  browser-polyfill.js    Mozilla webextension-polyfill (MPL-2.0, unmodified upstream)
```

The one architectural rule that makes the pacing feel right: **text is never
flattened to a plain string.** Every capture path normalizes into the same typed
token stream (`{ text, kind, headingLevel?, endsSentence, endsClause,
isParagraphEnd, isLong, isNumeric }`), so the timing engine and player are
source-agnostic. The Chrome differences are in [docs/chrome-port.md](docs/chrome-port.md).

## Build from source

```bash
npm ci                 # dev deps: web-ext, Readability, polyfill, PDF.js, fflate
npm test               # unit tests for the pure logic (tokenizer, timing, ORP, storage, player)
npm run build          # web, portable HTML, Firefox and Chrome
npm run lint           # web-ext lint
npx playwright-core install chromium  # once for browser testing
npm run test:browser   # browser smoke tests after building
npm run start:firefox  # launch a scratch Firefox with the extension loaded
```

Load it by hand: open `about:debugging#/runtime/this-firefox` → **Load Temporary
Add-on** → pick `manifest.json`.

Pure logic is unit-tested with the Node built-in test runner (no extra deps). The tests cover
the ORP pivot table and split, the tokenizer's classification and structure,
the timing multipliers / ramp / paragraph beat, the storage defaults+merge, and the
player state machine (transitions, sentence navigation, ramp, paragraph beats) under
a fake clock. `npm run test:browser` drives the portable file, the offline web app and
both extension surfaces in a real browser.

## License

The repository does not include a license file yet. Vendored libraries keep their respective
licenses (Readability and PDF.js under Apache-2.0, webextension-polyfill under MPL-2.0, fflate under MIT).
The build copies PDF.js and fflate and their licenses from the installed packages.

---

<p align="center">
  <a href="https://github.com/TerraByte-Dev"><img src="docs/assets/terrabyte-logo.png" alt="TerraByte Solutions LLC" width="64" /></a><br/>
  <sub>A project by <strong>TerraByte Solutions LLC</strong></sub>
</p>
