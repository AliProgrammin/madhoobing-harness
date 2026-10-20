---
id: F054
title: Board columns and the terminal panel collapse and expand
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

In a project, the user collapses the board to give the terminal the full width, or collapses the terminal to give the board the full width, and expands it again with one click.

## Done when

- [ ] A collapse control on the board side folds the board into a thin rail; the terminal dock then fills the width. A click on the rail expands the board again.
- [ ] A collapse control in the dock head folds the terminal into a thin rail; the board then fills the width. A click on the rail expands the terminal again.
- [ ] The drag grip still sets the split while both sides show, and the remembered width comes back after an expand.
- [ ] The collapsed state is remembered per project across a reload.
- [ ] Live herdr panes keep running while the terminal is collapsed (no pane is closed or restarted).
- [ ] The narrow-window layout (one column with the dock tab) still works.
- [ ] npm run typecheck and npm test pass in madhoobing-harness-ui; a browser-qa screenshot shows each of the three states.

## Notes

Decision D127 (board and terminal split collapses). Code: Workspace.tsx (pj, pj-main, tab-dock), Dock.tsx (width, dock-grip, localStorage dockWidth), styles.css .pj/.dock.

## Checks

- 2026-10-20 green: nice npm run typecheck (madhoobing-harness-ui) - exit 0, nice npx vitest run (madhoobing-harness-ui) - 147/147 pass; git.test.ts is flaky under load (2 runs of 3 failed 1-2 git tests, unrelated to F054)

## Evidence

- 2026-10-20 .factory/artifacts/F054-both.png - web build: both (local only)
- 2026-10-20 .factory/artifacts/F054-board-folded.png - web build: board-folded (local only)
- 2026-10-20 .factory/artifacts/F054-terminal-folded.png - web build: terminal-folded (local only)
- 2026-10-20 .factory/artifacts/F054-terminal-expanded.png - web build: terminal-expanded (local only)
- 2026-10-20 .factory/artifacts/F054-board-folded-after-reload.png - web build: board-folded-after-reload (local only)
- 2026-10-20 .factory/artifacts/F054-narrow-panel.png - web build: narrow-panel (local only)
- 2026-10-20 .factory/artifacts/F054-narrow-terminal.png - web build: narrow-terminal (local only)

## Commits

- c9ab465 board: memory, F054 new, F053 new
- 3ab9d34 F054 Fold the board or the terminal into a rail, remembered per project
- 88c248e F054 board: in review
