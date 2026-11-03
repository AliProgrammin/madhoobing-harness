---
id: F067
title: One heavy check at a time with verify run --heavy
milestone: M16
blocked-by: [F062]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

Parallel sessions never run two heavy builds at once on one Mac, and the time lost to waiting is visible.

## Done when

- [x] `verify run --heavy` and `target run` take one lock per machine, in the system temp folder.
- [x] Two parallel `verify run --heavy "sleep 2"` calls take about 4 s, not 2 s, and the second receipt records a wait of about 2 s.
- [x] A lock left by a killed process is freed (same rule as D036). Without `--heavy`, nothing waits. `npm test` passes.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Checks

- 2026-11-03 green: ./factory verify run --heavy nice npm test: pass (601 tests), nice node --test madhoob-harness/test/heavy.test.mjs

## Commits

- 89276e3 board: F067 to in-progress, F068 to in-progress, F069 to in-progress
- f22d1df F067 One heavy check at a time with verify run --heavy
- 421044a F067 A heavy check started by a heavy check does not wait for its parent
- 861b22b board: F067 to in-review, F068 to in-review
