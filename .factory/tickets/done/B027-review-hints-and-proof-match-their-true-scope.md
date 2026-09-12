---
id: B027
title: Review hints and proof match their true scope
milestone: M10
blocked-by: []
waiting-on:
owner: agent
session: harness-speed
---

## Goal

The CLI and reminders describe the review and proof that the work actually needs.

## Done when

- [x] In-review hints name direct checks for low risk, one review for normal risk, and blind verification only at boundaries or high risk.
- [x] Targeted ticket check entries never advance the boundary verification anchor.
- [x] Boundary reminders count todo and blocked work and respect required tickets and person-owned work.
- [x] Check records can include exact revision, scope, environment, result and timing without running commands or trusting old proof by default.
- [x] Regression tests cover legacy check records and misleading boundary cases.

## Notes

## Checks

- 2026-09-12 green: node --test test/proof.test.mjs test/reminders.test.mjs (15 passed)
- 2026-09-12 green: npm test in madhoob-harness (376 passed)

## Commits

- 73b8f37 B027 Match review risk and preserve the scope of check proof
- 747154b B027 Isolate CLI test sessions and record passing M10 checks
