---
id: C041
title: Remove the desk, and make each report start with what was finished
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The user said on 2026-11-17: remove the desk, and report what was lately finished, so that the user understands what is implemented.

## Done when

- [x] The CLI has no `desk` command, writes no `desk/` folder and no `/desk/` ignore rule. Proved by a test.
- [x] `report` lists each ticket that reached done since the last report, one time, and says to start the reply with `Done:`. Proved by a test.
- [x] The agreement and the `harness-cli` skill say: after work, start with `Done:`, one line for each finished item.
- [x] The question rules of version 53 stay: a default holds no work, an old question does not hold the goal, no repeated question.
- [x] The 9 projects have version 54 and no `desk/` folder. The status line script of the user is the backup again.

## Commits

- 50b39e8 C041 Harness version 54: the desk is removed, and report lists what was finished
