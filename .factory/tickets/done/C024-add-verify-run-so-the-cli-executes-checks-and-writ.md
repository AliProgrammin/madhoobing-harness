---
id: C024
title: Add verify run so the CLI executes checks and writes the repository receipt
milestone: M11
blocked-by: []
waiting-on:
owner: agent
session: 74dad94f-fd48-4c7c-99f7-5607d6b84489
---

## Goal

The CLI can run the named checks itself and write a repository-wide receipt that the push reminder trusts.

## Done when

- [x] `./factory verify run --scope repository "<cmd>"...` runs each command in the project root, records its exit code and duration, and writes `.factory/artifacts/verify-<label>.json` with `scope`, `result`, the full `revision`, `worktree` (clean or SHA-256), `environment`, `checks`, `startedAt` and `durationMs`.
- [x] A check that exits non-zero gives `result: "fail"`, the command exits non-zero, and the receipt says which check failed. The reminder never anchors on it.
- [x] A dirty worktree gives a SHA-256 worktree digest, and the receipt says `worktree` is not clean, proved by a test.
- [x] After a passing receipt is committed, `verify-reminder.mjs --push` reports only files changed after that revision, proved by a test in `reminders.test.mjs`.
- [x] The `verify` and `harness-cli` skills, `./factory help`, and both template copies describe the command and no longer say the CLI never runs checks.
- [x] The CLI test suite passes with the new tests.

## Notes

Decision D105: the user chose that the command runs the checks itself. Reuse the receipt contract the reminder already validates. Optional `--label <id>` names the file; default is the milestone id or the date. `--scope` defaults to repository; a scoped receipt takes an array of paths and never advances the anchor.

## Checks

- 2026-09-12 green: npm test (madhoob-harness) - 382 passed, npm test (madhoobing-harness-ui) - 111 passed, node --check bin/factory.mjs

## Commits

- c2e6fb1 board: memory, C024 new, C025 new
- 2e3ab26 C024 Add verify run so the CLI executes checks and writes the repository receipt
