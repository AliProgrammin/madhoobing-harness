---
id: F086
title: Less record keeping for the same record
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The agent spends fewer calls and commits on the board, and the decisions, tickets and proof stay.

## Done when

- [ ] Measure first: a script drives one scripted journey (3 tickets from todo to done with checks, one decision, one report) and counts the `factory` calls and the git commits it needs. Record the before numbers in this ticket.
- [ ] One command closes a ticket: `./factory ticket done <id> "<check>"...` records the checks and moves it through review to done, with the same warnings as today. The separate commands still work.
- [ ] The board-commit hook makes at most one board commit per stop, and it folds into the previous commit when that commit is its own unpushed board commit of the same session. It never rewrites a pushed commit or a commit by a person. Proved by tests.
- [ ] The hint after `done` asks for one report per goal, not per ticket.
- [ ] The ticket scaffold is shorter: the goal line and the done-when list, with no empty sections.
- [ ] The same journey after the change needs at least 30% fewer `factory` calls and at least 50% fewer board commits. Record the after numbers.

## Measurements

- Script: `node madhoob-harness/scripts/measure-records.mjs --journey classic|short [--harness <dir>]`.
- Before, version 36, classic journey: 20 `factory` calls, 14 commits, 11 board commits.
- After, version 37, short journey (`ticket done`, one report): 12 `factory` calls (40% fewer),
  7 commits, 4 board commits (64% fewer).
- After, version 37, classic journey: 20 calls, 4 board commits. The fold of the board-commit hook
  alone removes the board commits; `ticket done` and one report remove the calls.
- The journey: 1 decision, then for each of 3 tickets `next`, a move to in-progress, a stop, a
  code commit, the checks and the review with a stop, the move to done with a stop; then the
  report and `goal done` with a stop. The 3 `ticket new` calls are setup and do not count.

## Notes

- Evidence: `compare-process.md` (30% of the main agent's calls go to records, against 7% with plain Claude; 94 of 322 commits are automatic board commits), `design-review.md`.

## Checks

- 2026-11-12 green: blind check of 2026-11-12: its requirement passes, ./factory verify run --heavy nice npm test exit 0, 642/642 at version 37 (agent run), my test in a temp project: the claim guard, the worktree claim, ticket done and the kill guard work

## Commits

- 9bc6973 B063 F085 F086 board: batch C tickets
- a9a4e87 B063 F085 F086 One session builds one ticket, free tickets run side by side, less record keeping (harness version 37)
