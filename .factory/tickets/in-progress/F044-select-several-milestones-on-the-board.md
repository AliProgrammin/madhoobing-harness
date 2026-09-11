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

- [ ] Checkboxes select multiple milestones without modifier keys.
- [ ] Every column shows the union of selected milestones without duplicate tickets.
- [ ] Each selected milestone has its own expandable description.
- [ ] No milestone can combine with named milestones. Clear filter restores all tickets.
- [ ] Project switches and tab changes retain each project selection.
- [ ] Tests, type checks, builds, and browser checks pass.

## Notes

Use the existing board style with a compact expandable checklist. No project file migration or installed app replacement.

## Checks

- 2026-09-11 green: npm run typecheck: exit 0, npm test: 93 pass, npm run build: exit 0, npm run check:milestones: exit 0, git diff --check: exit 0
