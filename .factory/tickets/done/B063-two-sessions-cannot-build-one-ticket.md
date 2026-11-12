---
id: B063
title: Two sessions cannot build one ticket
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A ticket that a live session holds cannot be taken or moved by another session without a clear override, and a claim is seen from every checkout of the repository.

## Done when

- [ ] A second session that runs `ticket move <id> in-progress`, `in-review` or `done` on a ticket that a LIVE other session holds gets exit 2 and a message that names the holder and the override `--take`. With `--take` it works, and the old holder's next command prints that the ticket was taken. A dead session's ticket is free as today. Proved by tests that fail first.
- [ ] A session stays live while it works: under Claude Code the existing heartbeat hook also refreshes on file edits, not only on Bash calls, so 31 minutes of edits is not a dead session. No new hook: the existing one covers more tools.
- [ ] `./factory ticket release <id>` gives a held ticket back, so a busy session does not hold a ticket that it left.
- [ ] A child agent moves tickets under its parent's session: when the environment names the parent session as the holder, the move is allowed. The app and a person pass a name with `--as`.
- [ ] Claims and heartbeats are shared between git worktrees of one repository. `next` in a worktree does not give out a ticket that a live session holds in the main checkout. Proved by a test with a real `git worktree`.
- [ ] `next` gives a ticket to one session only: a second session that asks within the heartbeat window gets the next free ticket, or a message that names the holder.

## Notes

- Evidence: `.factory/artifacts/audit-2026-11-10/cli.md` C1 and H4 (the repro), `independent-review.md` (the five cases the first design missed, and the worktree gap).

## Checks

- 2026-11-12 green: blind check of 2026-11-12: its requirement passes, ./factory verify run --heavy nice npm test exit 0, 642/642 at version 37 (agent run), my test in a temp project: the claim guard, the worktree claim, ticket done and the kill guard work

## Commits

- 9bc6973 B063 F085 F086 board: batch C tickets
- a9a4e87 B063 F085 F086 One session builds one ticket, free tickets run side by side, less record keeping (harness version 37)
