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
