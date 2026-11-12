---
id: M19
title: Speed and behavior: the 8 changes
requires: []
---

## Goal

Step 3 of the plan approved on 2026-11-12 (`.factory/plans/harness-vs-plain.html`, section "Changes with impact"): the 8 changes that take the best of the harness and of plain Claude. Each change has a mechanism, not only text, because the studies showed that text-only rules are often ignored.

## Ships when

- [x] Batch A, one version (34, 2026-11-12): a working result on day one, the agent tries before it hands a step over, done means seen working, plain words and the project's own README.
- [x] Batch B, versions 35 and 36 (2026-11-12): a question does not stop the work (`factory ask`), the stop hook sends a macOS notification, and the stop hook pushes only when it helps. 5 scenarios pass on a live Claude Code session and a live Codex session before it ships.
- [x] Batch C, version 37 (2026-11-12): less record keeping, tickets side by side, and a claim guard for a live session's ticket.
- [x] `nice npm test` exits 0 for each version, made with `release.mjs` (646/646 at version 38). A blind check of the milestone passed 9 of 10 requirements, and the one failure is fixed in version 38 with a test that failed first.
- [ ] The versions are rolled to orlan-claude and Agentic-lab after the user's go, with a backup first.

## Parked findings

- 2026-11-12 The build agent of batch A stopped its own test run with `pkill -f "npm test"`. The `parallel-agents` skill forbids a pattern kill, and the agent ignored it. A pattern kill can stop a test run of another agent on this machine. A text rule did not hold: batch C needs a mechanism, for example the command guard refuses `pkill -f` and `killall` in every mode and names `kill <pid>`.
- 2026-11-12 `update` adds no `## Access` section to an existing `project.md`, and a milestone file with no "Runs end to end:" line gets no hint. Older projects get these only for new files.
- 2026-11-12 The lint name check is a heuristic: it flags known names such as GitHub unless `--known` lists them. It runs only with `--reply`.
- 2026-11-12 After a rollout of version 35 or later, Codex stops trusting the stop hook in each project, because the hook command changed. A person must run `/hooks` in Codex once in each project.
- 2026-11-12 A stop where only ticket waits are left, with no `ask` question, sends no notification.
- 2026-11-12 Not run live: Cursor, OpenCode, `notify-send` on Linux, a real background job under Claude Code.
- 2026-11-12 (blind check, round 1) 9 of 10 requirements pass. The one failure, another session's direct close resets the push count, is the fix ticket of version 38. Proof rounds: 1.
- 2026-11-12 (blind check, low) The lint checks the first paragraph for the answer, not the first lines: a first-line answer followed at once by a list is flagged.
- 2026-11-12 (blind check, low) The notification text counts ticket waits as questions. With several waits, the wait line shows only ids.
- 2026-11-12 (blind check, low) `ticket wait` does not check holds: one session can put a wait on a ticket that another live session holds.
- 2026-11-12 (blind check, low) `ask --clear 7` for a missing question exits 0, and `ask --answer 99` exits 2. `ticket done <id>` with no check moves to done and only warns.
- 2026-11-12 (blind check, low) `status` shows "in progress: nothing" while a ticket is in in-review.
- 2026-11-12 (blind check, note) The `AGENTS.md` that `init` writes is 21,605 bytes with its skills list, over the 19,930 that the test holds for the template body.
- 2026-11-12 (blind check, note) The kill guard and the board commit hook run under Claude Code only. Cursor has its own limit of 4 pushes.
- 2026-11-12 The user's go ("plz fix that"): version 39 is in orlan-claude (commit d59ce76c there, backup in its `.factory/state/update-backup-2026-11-12`). `--chrome` is removed from the `ccw` function in `~/.zshrc` (backup `~/.zshrc.bak-2026-11-12-chrome`). Agentic-lab and the other projects still wait for the user's go.
- 2026-11-12 orlan-claude had the version 33 update in its files with no commit. The app carries version 33, so the app or an agent there ran the update. The "update applied but not committed" pattern is still open: the update must commit its own files or `next` must warn.
