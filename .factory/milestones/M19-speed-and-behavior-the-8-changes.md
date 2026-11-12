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
- [ ] Batch C, one version: less record keeping, tickets side by side, and a claim guard for a live session's ticket.
- [ ] `nice npm test` exits 0 for each version, made with `release.mjs`. A blind check of the milestone passes.
- [ ] The versions are rolled to orlan-claude and Agentic-lab after the user's go, with a backup first.

## Parked findings

- 2026-11-12 The build agent of batch A stopped its own test run with `pkill -f "npm test"`. The `parallel-agents` skill forbids a pattern kill, and the agent ignored it. A pattern kill can stop a test run of another agent on this machine. A text rule did not hold: batch C needs a mechanism, for example the command guard refuses `pkill -f` and `killall` in every mode and names `kill <pid>`.
- 2026-11-12 `update` adds no `## Access` section to an existing `project.md`, and a milestone file with no "Runs end to end:" line gets no hint. Older projects get these only for new files.
- 2026-11-12 The lint name check is a heuristic: it flags known names such as GitHub unless `--known` lists them. It runs only with `--reply`.
- 2026-11-12 After a rollout of version 35 or later, Codex stops trusting the stop hook in each project, because the hook command changed. A person must run `/hooks` in Codex once in each project.
- 2026-11-12 A stop where only ticket waits are left, with no `ask` question, sends no notification.
- 2026-11-12 Not run live: Cursor, OpenCode, `notify-send` on Linux, a real background job under Claude Code.
