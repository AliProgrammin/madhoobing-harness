---
id: B078
title: The app browser is dead after a page closes itself
milestone: 
blocked-by: []
waiting-on:
owner: agent
touches: [madhoobing-harness-ui]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The Browser tab of the app loads a page after an earlier page closed itself.

Seen on 2026-11-19 in the installed app (up 19 hours): the Browser tab is a white box for a plan page, with an empty console. Brave shows the page. Facts from the live app: one page process only, no connection to the page server, and no write to the stored browser data after 18:30 on 2026-11-18.

Cause, reproduced in the real app with `scripts/browser-close-check.mjs`: a page that calls `window.close()` makes Electron destroy the page of the browser view. The view stays in the window as a white box, and its `webContents` is undefined. `ensurePreview` then throws on `preview.webContents.isDestroyed()` at each call, so each later load fails with no message until the app starts again. The plan tool (Plannotator) has `window.close()` in its page, so each answered plan killed the browser. B077 fixed a different, real path (a new window) and did not fix this one.

## Done when

- [x] `scripts/browser-close-check.mjs` fails on the old code and passes on the new code (7 of 7): after a page closes itself, Reload, the address bar and a page from an agent each load, and the new view fills the panel.
- [x] The console of the panel says "The page closed itself" when that happens.
- [x] `scripts/browser-zoom-check.mjs` (36 of 36), `scripts/browser-switch-check.mjs` (11 of 11), type check and 226 unit tests pass.
- [ ] The user sees a plan page in the Browser tab of the installed app after an answered plan. Needs the install.

## Checks

- 2026-11-19 green: node scripts/browser-close-check.mjs (7 of 7, built app), node scripts/browser-zoom-check.mjs (36 of 36), node scripts/browser-switch-check.mjs (11 of 11), nice npx vitest run (226 of 226), nice npm run typecheck (exit 0)

## Commits

- a8be37d B078 The app browser loads again after a page closes itself
