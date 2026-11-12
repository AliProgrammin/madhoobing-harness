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

- [ ] In the dev build, the Files tab shows an activity bar, a file tree with the Harness / All files switch, tabs, breadcrumbs, a minimap and a status bar. A screenshot under `.factory/artifacts/editor/` proves it.
- [ ] A click on a file in the tree opens it in a tab. A second file opens in a second tab, and the first tab stays open. `scripts/editor-check.mjs` proves it.
- [ ] An edit marks the tab as not saved. Cmd+S writes the text to the file on disk. `scripts/editor-check.mjs` reads the file back and proves it.
- [ ] "Split editor" shows two panes side by side, each with its own CodeMirror view. The page has no CodeMirror view for a tab that does not show.
- [ ] A markdown file opens as a page, with a switch to edit it. An image or a pdf opens in the viewer. A file that the editor cannot show offers "Open elsewhere".
- [ ] The "memory" and "credentials" links of the project strip open that file in the Files tab.
- [ ] Search in all files lists real matches from the project, and a click on a match opens the file at that line.
- [ ] The same panel works in the web mode (`out/server/index.mjs`), proved by `scripts/editor-check.mjs` in its web run.
- [ ] `npm run typecheck` and the vitest suite exit 0.
