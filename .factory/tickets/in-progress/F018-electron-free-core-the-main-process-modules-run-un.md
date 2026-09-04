---
id: F018
title: Electron-free core: the main-process modules run under plain Node
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: normal
---

## Goal

The Electron main-process modules of `madhoobing-harness-ui` run under plain Node, so a web
server can use them. The Electron app keeps using them unchanged in behaviour.

## Done when

- [ ] `src/main/factory.ts`, `files.ts`, `registry.ts`, `herdr.ts`, `terminal.ts` and
      `lavish.ts` live in a folder with no `electron` import. Proved by a test that imports each
      under `node` (not Electron) and by `grep -L electron` over that folder.
- [ ] Everything host-specific goes through one small interface: where user data lives
      (`app.getPath('userData')` today), how to push an event to the page (`webContents.send`
      today), which node runs the vendored CLI (`process.execPath` with `ELECTRON_RUN_AS_NODE`
      today), and where the vendored harness sits (`process.resourcesPath` today). The Electron
      main process supplies one implementation.
- [ ] The 54 invoke channels are registered from one table of handlers that the Electron IPC
      layer walks, so a second host can walk the same table.
- [ ] `npm run typecheck`, `npm test` and `npm run check` in `madhoobing-harness-ui` are green,
      run and watched.

## Notes

The survey of the app is in this milestone's file under Notes. Terminal panes spawn `herdr`
through node-pty; keep that. The browser tab (`WebContentsView`) and the folder dialogs stay
Electron-only and out of the shared folder.

## Commits

- fd99788 board: M5 - the Harness app in the browser, served from the VM (F018-F023)

## Checks

- 2026-09-04 green: npm run typecheck, npm test, npm run build, node scripts/herdr-check.mjs, node scripts/create-check.mjs, node scripts/dock-check.mjs, node scripts/lavish-check.mjs, node scripts/handy-check.mjs, node scripts/skills-check.mjs, node scripts/review-check.mjs, node scripts/update-check.mjs, node scripts/evidence-check.mjs
