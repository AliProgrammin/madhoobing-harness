---
id: F087
title: The Files panel is the mock A editor: tree, tabs, breadcrumbs, minimap, split, status bar, on CodeMirror 6
milestone: M20
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The Files tab of the app shows the editor of mock A (`.factory/artifacts/design/editor-a-classic.html`) on CodeMirror 6, in the desktop app and in the web mode.

## Done when

- [x] In the dev build, the Files tab shows an activity bar, a file tree with the Harness / All files switch, tabs, breadcrumbs, a minimap and a status bar. A screenshot under `.factory/artifacts/editor/` proves it.
- [x] A click on a file in the tree opens it in a tab. A second file opens in a second tab, and the first tab stays open. `scripts/editor-check.mjs` proves it.
- [x] An edit marks the tab as not saved. Cmd+S writes the text to the file on disk. `scripts/editor-check.mjs` reads the file back and proves it.
- [x] "Split editor" shows two panes side by side, each with its own CodeMirror view. The page has no CodeMirror view for a tab that does not show.
- [x] A markdown file opens as a page, with a switch to edit it. An image opens in the viewer, with "Open elsewhere". `scripts/editor-check.mjs` proves both.
- [ ] A pdf and a video open in the same viewer. The viewer code did not change, but no check opens a pdf or a video.
- [x] The "memory" and "credentials" links of the project strip open that file in the Files tab.
- [x] Search in all files lists real matches from the project, and a click on a match opens the file at that line.
- [x] The same panel works in the web mode (`out/server/index.mjs`), proved by `scripts/editor-check.mjs` in its web run.
- [x] `npm run typecheck` and the vitest suite exit 0.

## Evidence

- 2026-11-12 .factory/artifacts/editor/editor-desktop-classic.png - real app screenshot by scripts/editor-check.mjs (local only)
- 2026-11-12 .factory/artifacts/editor/editor-desktop-split.png - real app screenshot by scripts/editor-check.mjs (local only)
- 2026-11-12 .factory/artifacts/editor/editor-web-split.png - real app screenshot by scripts/editor-check.mjs (local only)
- 2026-11-12 .factory/artifacts/verify-editor-f087-f088.json

## Commits

- 113a1bc F087 The Files tab is the mock A editor on CodeMirror 6
- cc7a078 F088 The editor check proves group by author and the image viewer; board
- 14a9301 F088 board: F087 and F088 are in review, with their checks
- c355493 F087 F088 Editor fix round 1: split close, text by content, git line counts, agents
- 50963ca F087 F088 Files editor fix round 2: readable side by side, no lost text, save errors, tab menu and overflow, agent bar

## Checks

- 2026-11-12 green: cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npx vitest run (32 files, 189 tests), cd madhoobing-harness-ui && node scripts/editor-check.mjs (40 checks, desktop and web), cd madhoobing-harness-ui && node scripts/e2e.mjs (25/25)
