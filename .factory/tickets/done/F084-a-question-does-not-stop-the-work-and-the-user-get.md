---
id: F084
title: A question does not stop the work, and the user gets a notification
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session:
---

## Goal

An agent with a question records it on the board, continues the work that needs no answer, asks all questions in one batch when nothing else can be built, and the user gets a system notification from the harness itself.

## Done when

- [ ] `./factory ask "<question>" --tried "<what I tried>" [--default "<what I do>"]` records a question that belongs to no ticket (a plan that waits for approval, a product choice) under `.factory/state` or the board, tied to the session. `./factory ask --list`, `--answer <n> "<text>"` and `--clear` exist. `status` and `next` show open questions. Proved by tests.
- [ ] The stop engine treats an open question of the session as a real wait: when a ticket with no wait is left in the goal, it gives one short push that names that ticket; when nothing else can be built, it lets the session stop and shows the wait line with the question text. A question never leads to 6 pushes. Proved by tests on the engine for the 4 hosts.
- [ ] When a session stops with an open question and nothing else to build, the stop hook sends ONE system notification for the batch: on macOS with the built-in `osascript`, on Linux with `notify-send` when it exists, else nothing. The text names the project and the first question. `notify: off` in `.factory/config` turns it off. No new hook: it runs in the existing stop hook. A test replaces the notifier with a PATH stub and reads its arguments; the tests never show a real notification.
- [ ] The agreement ("Questions and defaults") says it in the fewest words: record the question, continue, ask in one batch, a wait stays a hard stop for its ticket. The byte cap holds.
- [ ] Live proof before release: in a temp project, a real Claude Code session and a real Codex session each run these 5 scenarios with small prompts, and the result of each is recorded in `.factory/artifacts/F084-live.md`: (1) todo work and no question: the hook pushes; (2) a question and other free work: one push to the other ticket; (3) a question and nothing else: the session stops and the notifier runs once; (4) the user paused: silent; (5) goal done: silent. If a host cannot run headless with hooks, say exactly what failed and what you ran instead.

## Notes

- The user's idea of 2026-11-11: "what if the agent can work while it needs me ask, like it is not a full blocker ?" and of 2026-11-12: "can we keep them at harness level" (the notification).
- Evidence: time-study.md (62 h blocked on 51 questions), hooks.md finding H2 (a question is pushed 6 times on every host), independent-review.md (a plan that waits for approval belongs to no ticket, so it needs a session-level question; a wait stays hard; do not build a waiting ticket with its default).
- Design page: `.factory/plans/harness-questions-visual.html`.

## Hand-off

- 2026-11-12T10:22:09.579Z: session 347d217e-32f5-48a6-a14c-c71a3d825e4e hit its usage limit. The ticket is free for another session.
- The limit resets at 2026-11-15T09:00:00.000Z.
- Note: Batch A is done and verified. An agent builds batch B now. ## Batch A is done: harness version 34 - the 8 changes: a result on day one, the agent tries first, done means seen, plain words - Batch A works as harness version 34: live in this repo, not live yet in other projects or the installed app -
- Changed files (git status): none.

## Evidence

- 2026-11-12 .factory/artifacts/F084-live.md - live runs of the 5 scenarios on Claude Code and Codex

## Checks

- 2026-11-12 green: ./factory verify run --heavy nice npm test exit 0, 627/627 at version 36 (my run), nice node --test test/stop-hook.test.mjs exit 0, 50/50 (my run), node madhoob-harness/scripts/release.mjs --check exit 0 (my run), 5 live scenarios on Claude Code and Codex in .factory/artifacts/F084-live.md (agent run at version 35)

## Commits

- 07c9c3f F084 B062 board: batch B tickets
- 1ed364c F084 B062 Questions wait on the board, and the stop hook pushes only when it helps (harness version 35)
- a49e040 F084 B062 Record the verification receipt of harness version 35
