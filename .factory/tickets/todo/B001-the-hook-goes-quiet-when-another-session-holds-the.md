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

- [ ] With an in-progress ticket whose nudge is already spent, and other unblocked work on the
      board, the hook still pushes and names a ticket this session can actually take.
- [ ] A test proves it: spend the nudge, leave free work, stop again, assert a push.
- [ ] The fix lives in `.factory/hooks/engine.mjs`, so every host inherits it.
- [ ] `next` uses shared session claims to distinguish owned work, sibling work, and ready work in the current goal. It does not skip every in-progress ticket. A session claim does not remove work from milestone scope.
- [ ] The old behavior survives where it was right: a session whose own delegated work is
      genuinely in flight still gets one nudge and then silence, not a nag every turn.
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
