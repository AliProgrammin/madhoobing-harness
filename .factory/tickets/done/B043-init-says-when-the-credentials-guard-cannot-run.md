---
id: B043
title: init says when the credentials guard cannot run
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A user knows when the credentials pre-commit guard is not active.

## Done when

- [ ] Test: `init` on a repo with its own `.githooks/pre-commit` or a foreign `core.hooksPath` prints a warning that names the credentials guard (verify-M12 4-B, 4-C).
- [ ] Test: `init` that changes `core.hooksPath` away from a repo's `.git/hooks` with user hooks says so.

## Notes

From the M12 blind verification (`.factory/artifacts/verify-M12.md`), proof round 1.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 2cdba66 B043 init warns when the credentials guard cannot run and when user hooks in .git/hooks stop
