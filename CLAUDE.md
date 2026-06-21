# SpeedRead — app/CLAUDE.md  ·  Coding Context

> The **build** for SpeedRead lives here. This is the repo root (`git init` is here). This file
> is the canon for *writing the code*; the project-level floor plan is one level up at
> `../CLAUDE.md`. The `AGENTS.md` beside this only says "read this."

## What this is
A Firefox (Manifest V3) browser extension that turns selected text, articles, and PDFs into an
RSVP reading experience — one word at a time, flashed at a fixed position with a red ORP pivot
and structure-aware timing.

## Stack & shape
- **Manifest V3, Firefox-flavored** — event background, `browser.*` + `webextension-polyfill`,
  `browser_specific_settings.gecko.id` set.
- **Vanilla JS, no framework.** Keep the bundle tiny.
- **UI in a Shadow DOM root** so host-page CSS can't wreck the player (and vice-versa).
- Firefox first; architect for a later Chrome port, but don't spend effort on it in v1.

## Where things go (once scaffolded)
Full module map is in the spec (§3 Architecture). In short: `manifest.json`, `background.js`,
`content/`, `lib/`, `ui/`, `popup/`, `options/`, `vendor/`.

## The authority chain
- **Behavior contract / what to build →** `../02-spec/rsvp-reader-firefox-spec.md` — work its
  phases in order; each is independently runnable and testable.
- **Direction, scope, decisions →** `../01-planning/`.
- **Background knowledge →** `../03-reference/`.
- **Cutting a release →** `../04-ship/release-checklist.md`.

## Build / run (fill in as the build lands)
- Load unpacked: `about:debugging` → This Firefox → Load Temporary Add-on → pick `manifest.json`.
- Lint/build/sign later via `web-ext` (see the release checklist).

## Don'ts
- Don't keep live state in background globals (MV3 background is ephemeral) — persist via
  `browser.storage.local` and rebuild on wake.
- Don't use bare `chrome.*` — use `browser.*` + the polyfill.
