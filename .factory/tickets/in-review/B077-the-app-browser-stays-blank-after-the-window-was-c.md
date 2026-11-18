---
id: B077
title: The app browser stays blank after the window was closed and opened again
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The Browser tab of the app shows a page after the window was closed and opened again, and a failed load is never silent.

Seen on 2026-11-18: the Browser tab stayed blank white for http://localhost:4395 (a Plannotator page) while Brave showed the page. Facts: the page loads in Chromium, in Electron 33, in a copy of the browser view with its preload, cookies and zoom, and with a copy of the stored browser data. The running app (up 4 days 18 hours) had one renderer process only, and no connection to port 4395. So its browser view was not in the window or was dead. Probable cause, not proved on the live app: on macOS the app lives on after its window closes. `activate` makes a new window, and `ensurePreview` returned the view of the closed window, which is not in the new window. A probe proved that part: after close and a new window, the old view loads the page and the new window has 0 child views.

## Done when

- [x] `ensurePreview` makes a new view when the old one is destroyed or is not in the current window. Type check exit 0.
- [x] A main-frame load that fails, and a page process that stops, each add an error line to the console of the panel. A stopped page process gets one reload.
- [x] `scripts/browser-zoom-check.mjs` and the 225 unit tests pass on the new build.
- [ ] The user sees the plan page in the Browser tab of the installed app after a window close and open. Needs the install.

## Commits

- dc9e630 B077 The app browser gets a new view after the window closes, and a failed load shows in its console
