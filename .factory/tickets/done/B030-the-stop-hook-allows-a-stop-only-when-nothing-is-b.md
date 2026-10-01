---
id: B030
title: The stop hook allows a stop only when nothing is buildable
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The stop hook lets an agent stop only when nothing in the active milestones can be built.

## Done when

- [ ] Test: in a pushed turn, a board move does not allow the next stop while `next` returns implement (audit H1). The old test at `factory.test.mjs` that asserts the opposite is changed.
- [ ] Test: `goal done` with no session does not release a named session, and plain `next` clears that marker (H2).
- [ ] Test: own in-progress work with no background job is pushed (M1).
- [ ] Test: another session's in-review ticket is not pushed (M2).
- [ ] Test: a `next` call before 256 KB of tool output still counts as taking work (M3).
- [ ] Test: when the user said continue, the goal covers all active milestones, and `goal done` is refused while an in-review ticket in the same milestone is open (D108).

## Notes

Files: `.factory/hooks/engine.mjs`, `claude.mjs`, `codex.mjs`, `madhoob-harness/bin/factory.mjs` (next held logic). Edit the template copy and keep the root copy byte-identical.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 0612ae9 B030 F046 B035 F050: stop only when nothing is buildable, quieter and safer hooks
