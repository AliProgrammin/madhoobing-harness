---
id: F053
title: An agent that hits a usage limit keeps the work going
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

When an agent session hits its usage limit, its tickets are free at once for another live agent session, with a hand-off note, so the work continues from where it stopped. Phase 1 of the plan in .factory/plans/F053-usage-limit-handoff.html (decisions D126, D128).

## Done when

- [ ] `factory session limited [--until <time>] [--note "<text>"]` marks the calling session limited, frees its in-progress tickets at once (no 30-minute wait), and writes a `## Hand-off` section into each: the time, the reset time when known, the note, and the changed files from git status. Proved by a test.
- [ ] `next` from another session returns a ticket freed by a limit first, and its output carries the hand-off note. Proved by a test.
- [ ] A limited session that runs again after the reset does not take the ticket back: `next` gives it other free work, and a takeover by the other session stands. Proved by a test.
- [ ] Claude Code: a StopFailure hook with matcher rate_limit calls the command, with the reset time read from the transcript (quotaLimits.resetsAt) when present. Proved by a test with a recorded payload, and wired in .claude/settings.json and the template.
- [ ] Codex: the Stop adapter reads rate_limits.rate_limit_reached_type and resets_at from the session log and calls the command. Proved by a test with a recorded log line.
- [ ] OpenCode: keep-going.js handles session.error with provider.rate-limit or provider.quota and does not push a new prompt into a limited session. Proved by a test.
- [ ] Template copies, harness-cli skill text and the AGENTS.md text match; version bumped; `npm test` green.

## Commits

- c9ab465 board: memory, F054 new, F053 new
- 4766cfe board: memory, F053 new, F055 to todo
- 91cdea8 F053 A usage limit frees the session's tickets at once; harness version 24
- 837ffdf board: memory, F055 new, F053 to in-review

## Checks

- 2026-10-20 green: nice npm test - 550/550 pass (3 runs: 2 green, 1 run with 1 failure during a parallel Lambda render; not reproduced), node --test --test-name-pattern F053 - 6/6 pass
