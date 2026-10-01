---
id: B040
title: Every hook and command refuses an unsafe session id
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

No hook or command writes outside its folder because of a session id, and no value with a newline goes into a ticket.

## Done when

- [ ] Test: `verify-reminder` with `session_id` `../../../memory.md` writes nothing outside `.factory/state` (verify-B032 F6). Every hook that builds a path from a session id is checked the same way.
- [ ] Test: `ticket own <id> "bob\nx"` is refused (F7).

## Notes

From the blind verification of B032 (`.factory/artifacts/verify-B032.md`), round 1.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 37a6d99 B038 B039 B040 B041 F047 Keep CR files, user hooks and live sessions; say what an allowed stop waits on
- 93221d3 M12 B038-B040 to review, park update gaps
