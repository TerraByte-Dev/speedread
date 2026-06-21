# Chrome port — sanity check

Velocireader is Firefox-first (v1). The code is already written to port cleanly: every
extension call goes through `browser.*` with `vendor/browser-polyfill.js` loaded first in
**every** context (background, popup, options, and the injected content bundle), and the one
Firefox-only API (`wrappedJSObject`, in `pdf-extract.js`) is feature-detected and falls back. No
bare `chrome.*` anywhere in our code (verified).

What an actual Chrome/Chromium build would need to change — **manifest only, plus icons**:

| Area | Firefox (now) | Chrome change |
|------|---------------|---------------|
| Background | `"background": { "scripts": ["vendor/browser-polyfill.js", "background.js"] }` (event page) | `"background": { "service_worker": "background.sw.js" }`, where `background.sw.js` does `importScripts('vendor/browser-polyfill.js', 'background.js')` |
| `browser_specific_settings.gecko` | required (id, min version, `data_collection_permissions`) | remove — Chrome ignores/rejects it |
| Icons | SVG (`icons/icon.svg`) — Firefox supports SVG | Chrome needs **PNG** at 16/32/48/128; render the SVG to PNG and swap the `icons`/`action.default_icon` maps |
| Hotkey rebind | `browser.commands.update(...)` on the options page | Chrome has no `commands.update`; hide the rebind UI and point users to `chrome://extensions/shortcuts` |
| PDF | `wrappedJSObject` → pdf.js app API, `.textLayer` fallback | `wrappedJSObject` is absent → automatically uses the `.textLayer` fallback; Chrome's built-in PDF viewer exposes less, so treat PDF as a Firefox-primary feature |

Everything else is identical across both: MV3 `manifest_version`, `action` + popup,
`options_ui`, `commands` (`suggested_key`), `permissions` (`activeTab`, `scripting`, `storage`,
`contextMenus`), `web_accessible_resources` v3 shape, the lazy inject-on-gesture flow, and all of
`lib/`, `ui/`, and `content/`.

Not built in v1 by decision (focus the effort) — this file is the map for when it is.
