---
id: B018
title: The desktop app right-click menu stays off the terminal
milestone: M8
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

A right-click on the terminal pane of the desktop app shows herdr's own controls and nothing from the app. The viewer and the browser tab keep the app's menu.

## Done when

- [ ] A right-click over the terminal pane raises no context-menu event in the main process, proved by a headless check.
- [ ] A right-click over the viewer still raises the app's Copy, Paste, Cut and Select All menu, proved by the same check.
- [ ] npm run typecheck and npx vitest run are green.

## Notes

The user on 2026-09-07: herdr already ships with right-click controls, so the app's copy menu over the terminal is a second menu on top of it. Keep the app's menu where the app owns the surface.

## Checks

- 2026-09-07 green: cd madhoobing-harness-ui && node scripts/context-menu-check.mjs - 2/2 passed, cd madhoobing-harness-ui && npm run typecheck - exit 0, cd madhoobing-harness-ui && npx vitest run - 84 passed

## Commits

- ac5e2e5 board: M8 planned - B018, C012, F039, C011 waiting on the production branch
- accad8a B018: the app's right-click menu stays off the terminal, where herdr has its own
