---
id: F109
title: A switch in the top bar of the app sends pages to the Harness browser or to the default browser
milestone: 
blocked-by: []
waiting-on:
owner: agent
touches: [madhoobing-harness-ui]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The user chooses where a page opens: in the browser of the app, or in the default browser of the machine. A switch in the top bar, next to the theme button, sets it. The choice stays after a restart.

Asked on 2026-11-18. Default: the browser of the app, as before.

## Done when

- [x] The top bar of the desktop app has a switch next to the theme button. Its icon and its tooltip say where pages open now.
- [x] With the switch on "default browser", each of these opens in the default browser and the app stays on its tab: a page an agent hands over (`open <url>`, `.factory/state/browser.url`), a link in the terminal, an "open" button of the app (review, artifact, evidence), and a link in the app window. Proved by a unit test for the hand-over and a run of the built app.
- [x] With the switch on "Harness browser", all of them open in the Browser tab as before. The address bar of the Browser tab always loads in the app.
- [x] The choice is in `preferences.json` of the app and holds after a restart. Proved by a unit test.
- [x] The web build has no switch and opens pages as before. Proved by the code and the type check only: no run of the web build.
- [x] Type check and unit tests exit 0.

## Evidence

- 2026-11-18 .factory/artifacts/F109-switch-on.png - The top bar with the switch on the default browser (local only)

## Checks

- 2026-11-18 green: nice npm run typecheck (madhoobing-harness-ui, exit 0), nice npx vitest run (226 of 226), node scripts/browser-switch-check.mjs (11 of 11, built app)

## Commits

- f76b53f F109 A switch in the top bar sends pages to the Harness browser or to the default browser
