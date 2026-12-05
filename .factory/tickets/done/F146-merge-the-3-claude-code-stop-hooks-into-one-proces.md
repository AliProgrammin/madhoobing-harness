---
id: F146
title: Merge the 3 Claude Code Stop hooks into one process
milestone: M29
blocked-by: [F145]
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.factory/hooks/, madhoob-harness/templates/basic/.claude/settings.json]
made: 95
---

## Goal

Run the Claude Code Stop decision, board auto-commit, and boundary verification reminder in a single Node process per Stop event instead of spawning 3 separate processes.

## For whom and why

Every Claude Code user running the harness. Spawning 3 Node processes and reading `.factory/` 3 times on every turn adds avoidable latency at the end of every response.

## How to try it

Terminal in the repository root:

1. Inspect `madhoob-harness/templates/basic/.claude/settings.json` and confirm `hooks.Stop` has a single command entry pointing to `stop-runner.mjs`.
2. Run `cd madhoob-harness && nice node --test test/*hook*.test.mjs test/*stop*.test.mjs test/guard-matrix.test.mjs` and confirm all Stop hook, board-commit, and verify-reminder behaviors pass.
3. Run `node madhoob-harness/templates/basic/.factory/hooks/verify-reminder.mjs --push` in a git repo to confirm the pre-push CLI path still works unchanged.

## Done when

- [ ] `madhoob-harness/templates/basic/.claude/settings.json` invokes one Stop hook entrypoint (`stop-runner.mjs`) instead of 3 separate Stop hooks
- [ ] `stop-runner.mjs` parses stdin once, runs the stop decision (`claude.mjs` logic), runs board auto-commit (`board-commit.mjs` logic), runs boundary verify reminder (`verify-reminder.mjs` logic), and merges Claude Code hook JSON output safely without breaking push, wait, or StopFailure behavior
- [ ] Direct CLI invocation of `verify-reminder.mjs --push` (used by `.githooks/pre-push`) and existing exported/direct hook test invocations stay green
- [ ] Guard matrix and full harness tests pass with exit code 0

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 1b29b16 F146 F147 F148 F149: single-process Stop hook, lean skills pack, Architecture and release-readiness checks, OpenCode and Codex parity

## Checks

- 2026-12-05 green: cd madhoob-harness && nice node --import ./test/setup.mjs --test test/stop-runner.test.mjs test/stop-hook.test.mjs test/stop-hook-policy.test.mjs test/factory-hooks.test.mjs test/reminders.test.mjs test/guard-matrix.test.mjs
