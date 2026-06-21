# Velocireader

A Firefox (Manifest V3) **RSVP speed-reading** extension. It turns selected text,
whole articles, or PDFs into a one-word-at-a-time *flash* reading experience: each
word is flashed at a fixed screen position with a red **ORP pivot** letter, and the
pacing is **structure-aware** so titles, sentence ends, and paragraph breaks don't
whip by indistinguishably.

> Internal project codename: **SpeedRead**. Published product: **Velocireader**.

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
npm run lint         # web-ext lint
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

Velocireader stores your settings in `browser.storage.local` and nothing else. No
network calls, no telemetry, no data leaves your machine.

## License

Project code: see repository. Vendored libraries keep their own licenses
(Readability: Apache-2.0; webextension-polyfill: MPL-2.0) — see `vendor/`.
