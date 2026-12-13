# SpeedRead — app/CLAUDE.md  ·  Coding Context

> The **build** for SpeedRead lives here. This is the repo root (`git init` is here). This file
> is the canon for *writing the code*; the project-level floor plan is one level up at
> `../CLAUDE.md`. The `AGENTS.md` beside this only says "read this."

## What this is
A standalone web reader and Firefox/Chromium extensions that turn text, articles, and local files into an
RSVP reading experience — one word at a time, flashed at a fixed position with a red ORP pivot
and structure-aware timing.

## Stack & shape
- **Manifest V3, Firefox-flavored** — event background, `browser.*` + `webextension-polyfill`,
  `browser_specific_settings.gecko.id` set.
- **Vanilla JS, no framework.** Keep the bundle tiny.
- **UI in a Shadow DOM root** so host-page CSS can't wreck the player (and vice-versa).
- Firefox is the source manifest. `scripts/build.js` builds Chrome, Firefox, web and portable targets.
- `index.html` and `reader/` are the responsive reader. Keep document import and bookmarks on device.

## Where things go (once scaffolded)
Full module map is in the spec (§3 Architecture). In short: `manifest.json`, `background.js`,
`content/`, `lib/`, `ui/`, `popup/`, `options/`, `vendor/`.

## The authority chain
- **Behavior contract / what to build →** `../02-spec/rsvp-reader-firefox-spec.md` — work its
  phases in order; each is independently runnable and testable.
- **Direction, scope, decisions →** `../01-planning/`.
- **Background knowledge →** `../03-reference/`.
- **Cutting a release →** `../04-ship/release-checklist.md`.

## Build / run
- `npm ci` — dev dependencies and locally packaged file import libraries.
- `npm test` — unit tests for the pure logic (`node --test`, no extra deps).
- `npm run lint` — `web-ext lint` (warnings in vendored Readability and PDF.js).
- `npm run build` — `dist/` and target ZIPs under `web-ext-artifacts/`.
- `npm run test:browser` — after building and installing Playwright Chromium. Set ENGINE to firefox or webkit for other engines.
- `npm run start:firefox` — scratch Firefox with the extension loaded.
- Load unpacked: `about:debugging` → This Firefox → Load Temporary Add-on → pick `manifest.json`.

## Don'ts
- Don't keep live state in background globals (MV3 background is ephemeral) — persist via
  `browser.storage.local` and rebuild on wake.
- Don't use bare `chrome.*` — use `browser.*` + the polyfill.
