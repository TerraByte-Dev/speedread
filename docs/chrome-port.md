# Chrome build

Run `npm ci`, then `npm run build`. Select `dist/chrome/` in the browser's
**Load unpacked** dialog. Keep the Firefox source manifest in the repo root.
The build generates Chrome's manifest and worker. Extension calls use
`browser.*` with the packaged polyfill in Chromium.

## Differences handled by the build and runtime

| Area | Firefox (now) | Chrome change |
|------|---------------|---------------|
| Background | Event page with polyfill and background scripts | `worker.js` imports both scripts with `importScripts` |
| `browser_specific_settings.gecko` | required (id, min version, `data_collection_permissions`) | remove — Chrome ignores/rejects it |
| Icons | SVG (`icons/icon.svg`) — Firefox supports SVG | Chrome needs **PNG** at 16/32/48/128; render the SVG to PNG and swap the `icons`/`action.default_icon` maps |
| Hotkey rebind | `browser.commands.update(...)` on the options page | Chrome has no `commands.update`; hide the rebind UI and point users to `chrome://extensions/shortcuts` |
| PDF | Viewer integration where allowed | Use **Open file** in the reader when injection is restricted. Both builds include local PDF.js. |

Everything else is identical across both: MV3 `manifest_version`, `action` + popup,
`options_ui`, `commands` (`suggested_key`), `permissions` (`activeTab`, `scripting`, `storage`,
`contextMenus`), `web_accessible_resources` v3 shape, the lazy inject-on-gesture flow, and all of
`lib/`, `ui/`, and `content/`.

`npm run test:browser` exercises the Chromium build with a temporary profile. The test
copy grants loopback access for the local page fixture. No such grant is packaged.
