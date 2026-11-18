---
id: C042
title: The agreement forbids code in a Bash heredoc
milestone: 
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The agreement of each harness project tells the agent to put no code in a Bash heredoc. The agent writes the script to a file and runs it. Asked by the user on 2026-11-18, because Claude Code asks the user for such a heredoc, even in bypass mode.

## Done when

- [x] The agreement template has the rule in "Questions and defaults" and stays at or under 17,500 bytes (17,485). Two sentences were cut for room: "If you write 200 lines and 50 can do the job, rewrite it." and "A fix built on a guess solves a bug that nobody had."
- [x] Release 55: `node madhoob-harness/scripts/release.mjs --check` exit 0, `nice npm test` exit 0.
- [x] The 9 projects are on version 55 and each agreement has the rule. Stop hook, `next --peek` and `status` exit 0 in each.

## Checks

- 2026-11-18 green: nice npm test (repo root, exit 0), node madhoob-harness/scripts/release.mjs --check (exit 0)

## Commits

- fb4832e C042 Harness version 55: the agreement forbids code in a Bash heredoc
