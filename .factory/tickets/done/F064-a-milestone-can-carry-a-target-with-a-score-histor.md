---
id: F064
title: A milestone can carry a target with a score history
milestone: M16
blocked-by: [F062]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

A milestone can name a score command and a threshold, and each run of that command is stored, so an agent can climb toward a number.

## Done when

- [x] A milestone file can carry a `target:` block: score command, threshold, direction (up or down), plateau limit (default 5), run cap.
- [x] `factory target run <milestone>` runs the command, reads one JSON line `{"score": n, "cases": {...}}`, and appends it with the full revision and time to `.factory/targets/<milestone>.jsonl`. `factory target show` prints the history.
- [x] A test target whose script prints 0.4, then 0.7, gives 2 ledger lines and "not met" against 0.9.
- [x] The stop engine pushes "target not met, best 0.7 of 0.9" while the goal has no open ticket, and says it once per new score (D022). At 0.9 or more, `goal done` passes and the push stops.
- [x] A project with no target block gets no new output and no new step. `npm test` passes.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Commits

- 4f09ba5 M16 board: hill-climb goals milestone and tickets F064-F069
- d7ce43f board: F064 to in-progress, F065 to in-progress, F066 to in-progress
- 24f85bc F064 F065 A milestone target with a score ledger, plateau, regression and change stops
- 3757b8b F064 The app ships harness version 27: hill-climb goals

## Checks

- 2026-11-03 green: nice npm test (593 pass, 0 fail, exit 0)
- 2026-11-03 green: nice node --test madhoob-harness/test/target.test.mjs (14 pass)
