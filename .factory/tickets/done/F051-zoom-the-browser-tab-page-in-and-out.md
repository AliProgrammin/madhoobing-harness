---
id: F051
title: Zoom the Browser tab page in and out
milestone: M14
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The user zooms the page in the Browser tab without zooming the rest of the app.

## Done when

- [ ] The Browser toolbar shows zoom out, the zoom level as a percent, and zoom in. Clicking the percent resets to 100%.
- [ ] With the Browser page focused, Cmd +, Cmd - and Cmd 0 zoom that page only. With the app focused, they still zoom the app.
- [ ] Cmd + mouse wheel (Ctrl + wheel on other systems) and a trackpad pinch over the Browser page zoom that page only, in the same steps as the buttons, and the percent in the toolbar follows.
- [ ] The zoom level stays when the user moves to another page or reloads, and the address bar and console keep working.
- [ ] Tests or an e2e check prove each line, with screenshots `F051-*.png`.

## Notes

Use the preview view's own `webContents.setZoomFactor`. The web app (browser-hosted Harness) uses the browser's own zoom; say in the report what it does there. User request 2026-10-03: zoom with the mouse and with gestures too. Electron sends `zoom-changed` for Ctrl/Cmd + wheel, and `setVisualZoomLevelLimits` controls pinch.

## Checks

- 2026-10-03 green: npx vitest run (25 files, 146 tests), node scripts/browser-zoom-check.mjs 36/36, node scripts/e2e.mjs 25/25

## Commits

- 6f40724 F051 Add mouse and trackpad zoom
- 96e6306 F051 Zoom the Browser tab page in and out

## Evidence

- 2026-10-03 .factory/artifacts/F051-app-zoomed-by-menu.png (local only)
- 2026-10-03 .factory/artifacts/F051-buttons-125.png (local only)
- 2026-10-03 .factory/artifacts/F051-kept-after-reload.png (local only)
- 2026-10-03 .factory/artifacts/F051-pinched.png (local only)
- 2026-10-03 .factory/artifacts/F051-web-125.png (local only)
