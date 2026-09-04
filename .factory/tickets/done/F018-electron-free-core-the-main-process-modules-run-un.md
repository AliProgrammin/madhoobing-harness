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
- 25e6a02 board: F018 in progress, M5 survey notes
- 7030836 F018: the main-process modules run under plain node

## Checks

- 2026-09-04 green: npm run typecheck, npm test, npm run build, node scripts/herdr-check.mjs, node scripts/create-check.mjs, node scripts/dock-check.mjs, node scripts/lavish-check.mjs, node scripts/handy-check.mjs, node scripts/skills-check.mjs, node scripts/review-check.mjs, node scripts/update-check.mjs, node scripts/evidence-check.mjs

## Review, 2026-09-04 09:50

Read against the list by the orchestrator: `src/core/` holds nine files with no `electron`
import; `host.ts` has the four members the ticket named plus `openUrl` for the handoff; the
table carries 39 channels and the Electron layer 15, the same 54. `npm run typecheck` 0,
`npm test` 0 (26 tests). `npm run check` as one chain stops at `lavish-check` with 3 of 15 red
("serving a plan from the dock prints a url - none on the pane"), and it did so before this
ticket; every one of the eleven scripts is green alone, run and watched, including `e2e` 25/25
and `overlay-check` 11/11 after the fixture project got its harness back. Parked on M5.

## Evidence

- 2026-09-04 .factory/artifacts/orbit-factory-board/tickets/done/F018-orbit-6-integration-tests-for-the-action-and-the-t.md
