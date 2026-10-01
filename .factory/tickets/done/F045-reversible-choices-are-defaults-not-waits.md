---
id: F045
title: Reversible choices are defaults, not waits
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

An agent takes a default for an order, priority or reversible choice and keeps building; only a ticket that cannot pass without the answer waits.

## Done when

- [ ] `AGENTS.md` (template and root), the `grill` skill and the stop-hook push text state: order, priority and reversible choices get a default, recorded with `./factory memory add`, and are not a reason for `ticket wait`.
- [ ] `./factory ticket wait` prints a warning when the same text already waits on another ticket, proved by a test.
- [ ] `./factory ticket wait` help text says a wait must name the default the agent takes if the user does not answer.
- [ ] Moving a waiting ticket prints the question it clears, proved by a test (audit R12).

## Notes

Sources: pain point P2, orlan D071, Agentic-lab D184, audit R1 of the rules. The engine text change belongs to B030 if both touch it; keep one wording.

## Commits

- 023417d F045 Warn on a repeated wait and print the cleared question
- ee2e5ea F045 F046 B031 F048 F049 C027 One clear agreement with defaults, timeouts, heartbeats and safe secrets
- 97949cc F045 F046 B031 F048 F049 C027 Merge the agreement text; list the pre-commit hook, guard only the root credentials file, shorten the push text

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs
