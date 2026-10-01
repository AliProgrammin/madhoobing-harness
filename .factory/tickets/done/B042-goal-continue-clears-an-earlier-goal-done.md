---
id: B042
title: goal continue clears an earlier goal done
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

After `goal done`, `./factory goal continue` makes the stop hook push again while any active milestone has work.

## Done when

- [ ] Test: `goal done`, then `goal continue`, then open work in another milestone: the stop is pushed (verify-M12 1-A).

## Notes

From the M12 blind verification (`.factory/artifacts/verify-M12.md`), proof round 1.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- ca556de M12 File B042-B046 from the milestone blind verification
- adc8fe4 B042 goal continue clears the goal-done marker, so the stop hook pushes again
