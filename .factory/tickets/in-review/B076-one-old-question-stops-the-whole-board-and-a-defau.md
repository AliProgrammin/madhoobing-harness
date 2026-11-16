---
id: B076
title: One old question stops the whole board, and a default that was taken still counts as a wait
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

An old or answered-by-default question never stops a session that has free work.

Cause, seen in Forge on 2026-11-16: question Q4 ("the AWS login expired", asked with
`--blocks-goal` on 14 Nov) stayed open after the login worked again. `next` then returned stop
with "37 tickets are free, but not in the goal while Q4, Q5, Q6 wait", and the stop hook said
"Waiting on your answers to 7 tickets and 3 questions". Q5 and Q6 were the same question, with
"Default: no" in the text, and counted as "no default".

## Done when

- [x] A question with a default (`--default` or `default:` in its text, in each spelling) is not in the questions of `next`, and `--blocks-goal` has no effect on it. Proved by a test.
- [x] `goal continue`, or a ticket that the session moves to in-review or done, ends the hold of a `--blocks-goal` question. The question stays open. Proved by a test.
- [x] `ask` with the text of an open question records no new question. Proved by a test.
- [x] The stop hook does not say "Waiting on your answers" for waits that all have a default. Proved by a test.
- [x] `desk --line` says "N need you" and "N on default". `desk` lists the groups. `desk ok` takes each default. Proved by a test.
- [x] After the rollout, `./factory next --peek` for the stopped Forge session returns implement after `goal continue` on a copy of the Forge board.

## Steps

- [x] Reproduce it as a user, end to end
- [x] Find the cause
- [x] Make the smallest fix
- [x] Add a test that failed before the fix
- [x] Use it as a user again

## Commits

- 23fd015 B076 Harness version 53: a question with a default holds no work, and an old question no longer stops the board
