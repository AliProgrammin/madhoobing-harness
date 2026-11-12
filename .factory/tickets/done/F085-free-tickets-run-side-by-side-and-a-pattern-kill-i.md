---
id: F085
title: Free tickets run side by side, and a pattern kill is refused
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The orchestrator sees which tickets can start now, and an agent cannot stop the processes of other agents by a name pattern.

## Done when

- [ ] `./factory next` names the other unblocked tickets of the goal beside the one it returns (text and a JSON field), with one line that says to start agents for the ones that touch other files and to take a slot for each. Proved by a test.
- [ ] While a subagent or a background check runs, the wait line of the stop hook names the next free ticket when one exists ("While this runs: <id> <title>"). Proved by a test.
- [ ] The command guard refuses `pkill -f`, `pkill` by name and `killall` in every mode and names `kill <pid>`. A plain `kill <pid>` passes. The two local rules that exist stay. Proved by tests. Say in your report which hosts and which agents (main agent, subagents) the guard covers.
- [ ] The `parallel-agents` skill names the guard and the `next` list.

## Notes

- Evidence: `time-study.md` (69% of agent time has one agent; the main agent does its own work for 4% of a subagent run), and the M19 parked finding (a build agent ran `pkill -f "npm test"` on 2026-11-12).

## Checks

- 2026-11-12 green: blind check of 2026-11-12: its requirement passes, ./factory verify run --heavy nice npm test exit 0, 642/642 at version 37 (agent run), my test in a temp project: the claim guard, the worktree claim, ticket done and the kill guard work

## Commits

- 9bc6973 B063 F085 F086 board: batch C tickets
- a9a4e87 B063 F085 F086 One session builds one ticket, free tickets run side by side, less record keeping (harness version 37)
