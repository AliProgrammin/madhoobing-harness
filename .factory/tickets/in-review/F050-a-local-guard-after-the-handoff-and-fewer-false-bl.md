---
id: F050
title: A local guard after the handoff and fewer false blocks
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

After the handoff a local agent cannot kill the user's apps by accident, and cloud-guard stops refusing normal commands.

## Done when

- [ ] In local mode after the handoff, a broad `pkill` or `killall` (by name pattern, with `-f`) is refused, plus any pattern listed in `.factory/config` as `guard:`, proved by a test.
- [ ] Before the handoff line, nothing changes in local mode.
- [ ] Test: `git commit -m "Truncate long titles"`, `truncate -s 0 log.txt` and `grep -rn "DROP TABLE" src/` are allowed in cloud mode (audit M5), and real SQL drops through `psql` are still refused.

## Notes

Sources: P7, audit M5.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 0612ae9 B030 F046 B035 F050: stop only when nothing is buildable, quieter and safer hooks
