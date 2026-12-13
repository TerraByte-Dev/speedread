# Velocireader

Read one word at a time on a phone or desktop, or launch the reader directly on
a page in Firefox or Chrome. A highlighted letter stays in place while the timing
adapts to titles, punctuation, numbers, and paragraph breaks.

> SpeedRead is the internal project name. Velocireader is the user-facing name.

## Start reading

Run `npm ci` and `npm run build` in this directory. The build produces four local options.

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

---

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

- Select text → flash-read it with a stable red ORP pivot, starting at **250 WPM**.
- **Live speed control** (↑/↓, `+`/`-`, or the slider) — changes take effect mid-read
  and persist.
- **Whole-article reader mode** (Mozilla Readability) and **single-column PDF** reading.
- **Structure-aware timing:** headings held longer, clause/sentence pauses, a blank
  beat at paragraph breaks, and an optional ease-in ramp at start/resume.
- **Two surfaces:** a full-screen focus mode (default) and a small draggable widget,
  toggled live with `F`.
- **Sentence rewind** (←/→) and a **click-to-scrub** progress bar.
- **Deep customization:** theme, font, font size, ORP color, advanced timing knobs,
  and a rebindable launch hotkey. Everything persists locally.

## Keyboard (while the reader is open)

| Key | Action |
|-----|--------|
| `Space` | Play / pause |
| `↑` / `↓` (or `+` / `-`) | WPM up / down (persisted) |
| `←` / `→` | Jump back / forward one sentence |
| `F` | Toggle full-screen ↔ widget surface |
| `Esc` | Close |

Default launch hotkey: **`Alt+Shift+R`** (rebindable on the options page).
`Ctrl+Shift+R` was rejected — it is Firefox's hard-reload shortcut.

## Install / run (development)

```sh
npm install          # dev deps: web-ext, @mozilla/readability, webextension-polyfill
npm test             # unit tests for the pure logic (tokenizer, timing, ORP, storage, player)
npm run build        # web, portable HTML, Firefox and Chrome
npm run lint         # web-ext lint
npx playwright-core install chromium  # once for browser testing
npm run test:browser # browser smoke tests after building
npm run start:firefox  # launch a scratch Firefox with the extension loaded
```

Load it by hand: open `about:debugging#/runtime/this-firefox` → **Load Temporary
Add-on** → pick `manifest.json`.

## Architecture

Vanilla JS, no framework, tiny bundle. UI lives in a **Shadow DOM** root so the host
page's CSS can't wreck the player and ours can't leak into the page. Content scripts
are **injected lazily** by the background on a user gesture (via `activeTab` +
`scripting`) — nothing runs on pages you don't read.

```
manifest.json            MV3, gecko id, commands, permissions
background.js             event background: hotkey / menu / popup -> inject + launch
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
vendor/
  readability.js         Mozilla Readability (Apache-2.0, unmodified upstream)
  browser-polyfill.js    Mozilla webextension-polyfill (MPL-2.0, unmodified upstream)
```

The one architectural rule that makes the pacing feel right: **text is never
flattened to a plain string.** Every capture path normalizes into the same typed
token stream (`{ text, kind, headingLevel?, endsSentence, endsClause,
isParagraphEnd, isLong, isNumeric }`), so the timing engine and player are
source-agnostic.

## Tests

Pure logic is unit-tested with the Node built-in test runner (no extra deps):

```sh
npm test
```

Covers the ORP pivot table and split, the tokenizer's classification and structure,
the timing multipliers / ramp / paragraph beat, the storage defaults+merge, and the
player state machine (transitions, sentence navigation, ramp, paragraph beats) under
a fake clock.

## Privacy

Reading material is processed on the device. By default only settings are saved.
The bookmark button saves extracted text in IndexedDB and a position in local
storage. There is no account, telemetry, or cross-device sync. Each browser
profile and site origin has its own library. Clearing site data or removing
the extension can remove saved items. Opening the portable file from another
path may use a different library. The web app caches its own assets for offline use.

## License

Vendored libraries keep their respective licenses (Readability and PDF.js under
Apache-2.0, webextension-polyfill under MPL-2.0, fflate under MIT). The build
copies PDF.js and fflate and their licenses from the installed packages.
