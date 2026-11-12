---
id: B064
title: Another session's direct close does not reset the push count
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The push count of a session changes only with that session's own progress, the help text about a pause is true, and the kill guard has no easy way around it.

## Done when

- [ ] Repro from the blind check of 2026-11-12: session s1 runs `next`, then 5 stops (count 5). Session s2 runs `ticket new X` and `ticket done <id> true`, or moves a ticket from todo straight to in-review or done, or runs `ticket release` on its own ticket. The next stop of s1 is push 6, then the hand-back. It is not push 1. Proved by a test that fails first.
- [ ] A ticket that a session moves to in-review or done carries that session, also when it never went through in-progress.
- [ ] The help of `pause` and `next` says who lifts a pause: the session that set it, a shell with no session id, or `goal continue`. No help line says that any `factory next` removes it.
- [ ] The command guard also refuses a kill by pattern through indirection: `pgrep ... | xargs kill`, `kill $(pgrep ...)`, `kill \`pgrep ...\``. A plain `kill <pid>` and `pgrep` alone still pass. Proved by tests.
- [ ] Every stop hook test passes. The full suite passes. Release 38 with `release.mjs`, and its check exits 0.

## Checks

- 2026-11-12 green: nice node --test test/stop-hook.test.mjs exit 0, 57/57 (my run), nice node --test test/sessions.test.mjs exit 0, 12/12 (my run), node madhoob-harness/scripts/release.mjs --check exit 0 at version 38 (my run), ./factory verify run --heavy nice npm test exit 0, 646/646 (agent run 2)

## Commits

- 65cce0b B064 board: fix from the blind check of M19
- 65a8509 B064 Push count follows only this session's tickets, pause help names who lifts it, guard refuses kill through pgrep (harness version 38)

## Evidence

- 2026-11-12 .factory/artifacts/verify-b064-find.json
- 2026-11-12 .factory/artifacts/verify-b064.json
