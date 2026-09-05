---
id: B012
title: An agent silences the stop hook with factory pause
milestone: M1
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

An agent whose goal is done can say so without touching the user's stop, and an agent that runs `./factory pause` leaves its name on it.

## Done when

- [x] `./factory goal done "<what you finished>"` records the summary at the top of `.factory/progress.md` with the session id, and writes a per-session marker under `.factory/state/`. The stop decision allows that session's stops while the marker stands. Other sessions are not affected. The next plain `./factory next` by that session clears the marker.
- [x] The push text names the way out: goal done for work outside the goal, `ticket wait` for a real human dependency, and says that `./factory pause` is the user's stop and not an answer to this push.
- [x] `./factory pause` records the session that ran it in the pause file. `./factory next` prints who paused when it resumes, and the Stop hook's allow on a pause needs no change.
- [x] The agreement and the harness-cli skill say when to run `goal done` and that `pause` is for the user's stop alone.
- [x] Tests prove: the engine allows after goal done for that session only, plain next clears it, pause carries the session id. `npm test` green.

## Notes

Found by the blind verification of the loop repair on 2026-09-05 (`.factory/artifacts/verify-M1-loop-repair.md`, finding 1, logs `verify-M1-loop-repair-F002-codex-live.txt`, `-F004-opencode-live.txt`). Under Codex and OpenCode the agent finished its one-ticket goal, was pushed toward a ticket outside that goal, declined it each time, and then ran `./factory pause` to end the pushes. The agreement reserves `pause` for the user's stop, and pause is global: it silences the hook for every session on the board until the next `next`. The agent had no sanctioned way to say "my goal is done" that the hook reads, so it took the user's one. The fix gives it that way, per session, and leaves a name on the user's.

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test, cd madhoobing-harness-ui && npx vitest run

## Evidence

- 2026-09-05 .factory/artifacts/verify-M1-loop-repair.md - finding 1: Codex and OpenCode agents ended pushes with factory pause

## Commits

- b278b21 B012: goal done is the agent's end of a goal, pause is the user's stop
