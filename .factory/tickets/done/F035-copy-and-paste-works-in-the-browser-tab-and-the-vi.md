---
id: F035
title: copy and paste works in the browser tab and the viewer
milestone: M7
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A person can select and copy text in the browser tab and in the artifact viewer, and paste into fields there, with the keyboard and with a right-click menu.

## Done when

- [ ] In the browser tab, Cmd+C, Cmd+V, Cmd+X and Cmd+A work on the page's own text and fields.
- [ ] Right-click in the browser tab opens a menu with Copy, Paste, Cut, Select All, Copy Link (on a link), Back, Forward and Reload. Items that do not apply are disabled.
- [ ] In the artifact viewer, text is selectable, Cmd+C copies it, and right-click offers Copy and Select All.
- [ ] The menu items copy real text: proved by copying from a page, then pasting into the app's search field, in the running app.
- [ ] `npx vitest run` green.

## Notes

The user's words: the ability to copy and paste things, in the browser tab and in the artifact viewer. The in-app browser is a `WebContentsView` created in `src/main/index.ts`. Nothing wires a context menu or Edit roles today: no `Menu`, no `context-menu` listener, no `clipboard` use in main. The default Electron menu carries Edit roles on macOS, so check what already works before adding.

## Checks

- 2026-09-05 green: cd madhoobing-harness-ui && npx vitest run, cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npm run build, node scratch f035-check.mjs: 7 of 7 ok
- 2026-09-05 green: cd madhoobing-harness-ui && npx vitest run - 64 pass after d3abeb5, the core-rule fix

## Commits

- 63edb53 F035: copy and paste in the browser tab and the viewer

## Evidence

- 2026-09-05 .factory/artifacts/F035-copy-paste-check.txt
