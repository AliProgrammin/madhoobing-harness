---
id: F004
title: Tests for issue.add_labels/remove_labels incl. no-ops and concurrent add (ORBIT-3)
milestone: M2
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Automated tests prove `issue.add_labels` / `issue.remove_labels` work, cover the
no-op edge cases, and prove the concurrent-different-labels case keeps both.

## Done when

- [ ] Integration tests (real DB, in `server/issues.integration.test.ts`) cover both actions: add labels, remove labels, and access-control denial for a member of another workspace
- [ ] No-op cases tested: adding a label already present, and removing a label not present — both succeed with labels unchanged and no audit row
- [ ] A concurrent test runs two `add_labels` of two different labels on the same issue in parallel and asserts both labels are present afterwards
- [ ] The audit log records `issue.update` with `changed.labels` on a real label change
- [ ] Unit tests cover any pure label-merge helper (dedupe, preserve order) if extracted
- [ ] `npm run test` and `npm run test:integration` pass

## Notes

Mirrors the membership/tenant-isolation patterns already in
`server/issues.integration.test.ts`. The concurrency test relies on Postgres
row-level locking — the server mutation must serialize on the row (e.g.
`SELECT ... FOR UPDATE` inside a transaction) for the test to be stable.

## Checks

- 2026-09-03 green: npx tsc --noEmit, npx eslint server/issues.ts lib/labels.ts lib/actions/defs/issues.ts, npm run actions:check, npx vitest run, npm run test:integration

## Evidence

- 2026-09-03 .factory/artifacts/F003-F004-C002-labels-transcript.md
