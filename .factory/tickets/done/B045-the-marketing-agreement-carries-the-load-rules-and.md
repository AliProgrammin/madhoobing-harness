---
id: B045
title: The marketing agreement carries the load rules and the two-round limit
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The marketing agreement states the same load and proof rules as the basic one.

## Done when

- [ ] Test: the marketing `AGENTS.md` has the machine load rules and the two-round proof limit (verify-M12 7-A).

## Notes

From the M12 blind verification (`.factory/artifacts/verify-M12.md`), proof round 1.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 5f02e89 B045 The marketing agreement carries the machine load rules and the two-round proof limit
