---
id: F038
title: The app's top-bar mark and the web favicon are the pixel octopus
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

The mark at the top left of the app window and the favicon of the web app show the pixel octopus, the same source as the Dock icon.

## Done when

- [ ] The top-bar mark is the octopus head, rendered from resources/icon-source.png by scripts/make-icon.mjs, and a screenshot shows it.
- [ ] The web app serves /favicon.png to the sign-in page and to the app page, and both pages link it.
- [ ] npm run typecheck, npx vitest run and node scripts/web-check.mjs are green.

## Notes

The user asked for it on 2026-09-07: the icon in the app must be the new octopus icon and favicon. At 24 pixels the whole scene is a blob, so the mark is the head alone.

## Checks

- 2026-09-07 green: cd madhoobing-harness-ui && npm run typecheck - exit 0, cd madhoobing-harness-ui && npx vitest run - 84 passed, cd madhoobing-harness-ui && node scripts/web-check.mjs - 77/77 passed
- 2026-09-07 green: npm run dist - signing 4 passed, packaged 14/14 passed

## Evidence

- 2026-09-07 .factory/artifacts/F038-mark-topbar.png - the octopus head as the top-bar mark in the running app (local only)
- 2026-09-07 .factory/artifacts/F038-mark-real-window.png - the whole Dock icon as the mark in the real Harness window after the relaunch (local only)

## Commits

- 14f18d3 F038: the top-bar mark and the web favicon are the pixel octopus's head
- 7e31bd2 board: F038 in review, C010 in progress
