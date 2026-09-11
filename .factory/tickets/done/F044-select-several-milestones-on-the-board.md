---
id: F044
title: Select several milestones on the board
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

The user can view several milestones together on the board.

## Done when

- [x] Checkboxes select multiple milestones without modifier keys.
- [x] Every column shows the union of selected milestones without duplicate tickets.
- [x] Each selected milestone has its own expandable description.
- [x] No milestone can combine with named milestones. Clear filter restores all tickets.
- [x] Project switches and tab changes retain each project selection.
- [x] Tests, type checks, builds, and browser checks pass.

## Notes

Use the existing board style with a compact expandable checklist. No project file migration or installed app replacement.

## Checks

- 2026-09-11 green: npm run typecheck: exit 0, npm test: 93 pass, npm run build: exit 0, npm run check:milestones: exit 0, git diff --check: exit 0

## Commits

- 6e736e2 F044 Select multiple milestones on the board

## Evidence

- 2026-09-11 .factory/artifacts/F044-checks.md
- 2026-09-11 .factory/artifacts/F044-milestone-desktop.png (local only)
- 2026-09-11 .factory/artifacts/F044-milestone-narrow.png (local only)
- 2026-09-11 .factory/artifacts/verify-F044.md
