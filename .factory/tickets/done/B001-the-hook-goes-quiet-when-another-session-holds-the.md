---
id: B001
title: the hook goes quiet when another session holds the next ticket
milestone: M1
blocked-by: [F001]
waiting-on:
---

## Goal

An agent that stops with free work on the board gets pushed back into it, even when the ticket
`next` names first belongs to somebody else.

## Done when

- [ ] `ticket move <id> in-progress` records the session that holds the ticket in a `session:`
      field, read from `FACTORY_SESSION`, else `CLAUDE_CODE_SESSION_ID`. With neither set the field
      stays empty and nothing else changes.
- [ ] `next --session <id>` treats an in-progress ticket held by a different session as held
      elsewhere: it is skipped, listed under `heldElsewhere`, and never removes the ticket from
      its milestone. Ready work is returned instead. Without `--session`, `next` behaves as today.
- [ ] A ticket held by another session can be taken over on purpose: `ticket move <id>
      in-progress` on a ticket already in-progress re-records the session and prints the old one.
      Nothing takes a ticket over by itself.
- [ ] The Claude adapter passes its `session_id` to `next --peek`. A test proves the B001 shape:
      an in-progress ticket held by another session, its nudge already spent, free work on the
      board, stop again, and the hook pushes the free work by name.
- [ ] The old behavior survives where it was right: a session whose own delegated work is in
      flight still gets one nudge and then silence, not a nag every turn. The existing hook tests
      pass unchanged.
- [ ] `owner` keeps its meaning: a person. Only `owner` excuses a ticket from a milestone; a
      session claim never does.
- [ ] `npm test` green.

## Notes

**Measured on 2026-09-01, in Agentic-lab.** A session closed F039, wrote a good report, and ended
its turn. The hook fired and stayed silent. Free work sat on the board - F042, F045, F049 and more.

The cause, exactly. `sayOnce` exits the process on both paths: it speaks and exits, or finds the
key already said and exits. So once an in-progress ticket has had its one nudge, the hook can never
reach its push branch while `next` keeps returning that ticket. `next` kept returning C032, which
another session had claimed at 10:30 and held all day. That session's said-file held seven spent
in-progress keys, so this had been happening for hours.

Two rules collide to make it:
- `next` returns the in-progress ticket first, because the agreement says finish what is started.
- The hook refuses to mention in-progress work more than once, because on 2026-08-06 it nagged 162
  times in 30 minutes about work that could not move.

Both rules are right on their own. The bug is that the hook takes one answer from `next` and that
answer is a ticket it has promised never to mention again.

The earlier skip-in-progress proposal is superseded by the 2026-09-05 audit. Agent records and
ticket ownership must be resolved together by the shared state reader. Each hook consumes that
result; it must not maintain its own ownership parser. Missing liveness is unknown, not proof of
death. See `.factory/artifacts/harness-plan-2026-09-05.md`. This ticket remains unimplemented.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- 3bfc718 board: the work-loop repair goal - C005 filed, B001 and F001 criteria updated, C001 and B011 re-ordered
- 167c92b board: progress, F001 to done, B001 to in-progress
- f53d396 B001: session claims that next reads

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test
