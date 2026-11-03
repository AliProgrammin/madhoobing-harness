---
id: F065
title: Plateau stop, regression catch and target-change stop
milestone: M16
blocked-by: [F064]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

A climb stops by itself when it wastes runs or breaks an old win, and the user decides the next step.

## Done when

- [x] After the plateau limit of runs with no new best score, `target run` records a `ticket wait` with the score history and a default, and the stop engine goes quiet.
- [x] A case that passed in an earlier run and fails now makes `target run` exit 1 and name the case (test: "inward-heelflip").
- [x] The ledger stores a hash of the target block. A change to the threshold or the command after the first run prints "target changed" in `target run` and in the stop engine, and becomes a question for the user.
- [x] The run cap stops the push the same way. `npm test` passes.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Checks

- 2026-11-03 green: nice npm test (593 pass, 0 fail, exit 0)

## Commits

- d7ce43f board: F064 to in-progress, F065 to in-progress, F066 to in-progress
- 24f85bc F064 F065 A milestone target with a score ledger, plateau, regression and change stops
