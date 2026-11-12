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

## Notes

- Evidence: `compare-process.md` (30% of the main agent's calls go to records, against 7% with plain Claude; 94 of 322 commits are automatic board commits), `design-review.md`.
