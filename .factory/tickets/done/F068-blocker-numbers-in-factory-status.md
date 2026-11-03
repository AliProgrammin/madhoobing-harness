---
id: F068
title: Blocker numbers in factory status
milestone: M16
blocked-by: [F062, F067]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

The user sees in one command what slows the agents down.

## Done when

- [x] `factory status` adds: time waited for the heavy lock, total check time, the slowest check, how often the same check went red, waits on the user, usage-limit stops, and target plateau state. Numbers only, no advice (D012).
- [x] On a fixture with 3 receipts, `status --json` returns the right sums and the slowest check. `npm test` passes.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Checks

- 2026-11-03 green: ./factory verify run --heavy nice npm test: pass (601 tests), nice node --test madhoob-harness/test/heavy.test.mjs

## Commits

- 89276e3 board: F067 to in-progress, F068 to in-progress, F069 to in-progress
- 4b06100 F068 Blocker numbers in factory status
- 863818a F068 Record the M16 harness verification receipt
- 861b22b board: F067 to in-review, F068 to in-review
