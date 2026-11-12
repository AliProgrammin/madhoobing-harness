---
id: B062
title: The stop hook pushes only when it helps
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session:
---

## Goal

The stop hook reads the board before it speaks, counts only its own session, and does not repeat a long text.

## Done when

- [ ] With todo work and a running background job that is not past its timeout, the hook pushes for the todo work. Today it shows only "Waiting on background work" (hooks.md H1). Proved by a test that fails first.
- [ ] The push budget counts the tickets of this session only. Ticket moves by another session do not reset it (hooks.md H3: 12 pushes in 12 stops). Proved by a test that fails first.
- [ ] The full push text shows once per board state. Each later push for the same state is one short line (hooks.md M2: the same 890 bytes 6 times).
- [ ] A job that the agent checked and found healthy is not pushed again for the same reason within its timeout (session-22b77fdb.md: 6 false alarms on a healthy tunnel). Say in your report how the hook knows.
- [ ] A plain `next` from another session does not lift the user's pause (hooks.md M3). A failed `next --peek` never runs a real `next` (hooks.md M4). Each with a test.
- [ ] The Codex hook works in a project with no git repository and in a subfolder (hooks.md M6).
- [ ] Every existing stop-hook test still passes, and the hook still fails open on any error.

## Notes

- Evidence: `.factory/artifacts/audit-2026-11-10/hooks.md` (the decision table and each finding with its repro), compare-process.md (10 of 13 pushes changed no file).
- The stop hook is the most sensitive part of the harness. Keep each change small and separate.

## Hand-off

- 2026-11-12T10:22:09.579Z: session 347d217e-32f5-48a6-a14c-c71a3d825e4e hit its usage limit. The ticket is free for another session.
- The limit resets at 2026-11-15T09:00:00.000Z.
- Note: Batch A is done and verified. An agent builds batch B now. ## Batch A is done: harness version 34 - the 8 changes: a result on day one, the agent tries first, done means seen, plain words - Batch A works as harness version 34: live in this repo, not live yet in other projects or the installed app -
- Changed files (git status): none.

## Checks

- 2026-11-12 green: ./factory verify run --heavy nice npm test exit 0, 627/627 at version 36 (my run), nice node --test test/stop-hook.test.mjs exit 0, 50/50 (my run), node madhoob-harness/scripts/release.mjs --check exit 0 (my run), 5 live scenarios on Claude Code and Codex in .factory/artifacts/F084-live.md (agent run at version 35)

## Commits

- 07c9c3f F084 B062 board: batch B tickets
- 1ed364c F084 B062 Questions wait on the board, and the stop hook pushes only when it helps (harness version 35)
- a49e040 F084 B062 Record the verification receipt of harness version 35
- efa4323 B062 The stop hook asks about a checked background job again after twice as long (version 36)
