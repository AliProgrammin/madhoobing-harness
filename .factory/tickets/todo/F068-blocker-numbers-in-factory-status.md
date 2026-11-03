---
id: F068
title: Blocker numbers in factory status
milestone: M16
blocked-by: [F062, F067]
waiting-on:
owner: agent
---

## Goal

The user sees in one command what slows the agents down.

## Done when

- [ ] `factory status` adds: time waited for the heavy lock, total check time, the slowest check, how often the same check went red, waits on the user, usage-limit stops, and target plateau state. Numbers only, no advice (D012).
- [ ] On a fixture with 3 receipts, `status --json` returns the right sums and the slowest check. `npm test` passes.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D135.

