---
id: F003
title: issue.add_labels and issue.remove_labels actions with concurrency-safe server logic (ORBIT-3)
milestone: M2
blocked-by: []
waiting-on:
owner: agent
---

## Goal

An agent can add or remove a single label on an issue without overwriting the
labels a person or another agent set, via two agent actions defined once in
`lib/actions/defs/issues.ts` that delegate to concurrency-safe server logic.

## Done when

- [ ] `issue.add_labels(key, labels[])` and `issue.remove_labels(key, labels[])` are `defineAction`s in `lib/actions/defs/issues.ts`, added to `issueActions`, with scope `issues:write`
- [ ] Each action's `run` resolves the key, delegates to a new server function in `server/issues.ts` (no business logic in `run`, no bespoke API route), and returns the issue with its labels after the change via `getIssue(key)`
- [ ] The server label mutations are atomic (a single DB transaction/statement) so two concurrent `add_labels` of two different labels on the same issue both keep both labels
- [ ] Adding a label already present, and removing a label not present, are no-ops that succeed without changing the labels
- [ ] Each label change is recorded in the audit log (`AUDIT_ACTIONS.ISSUE_UPDATE`, `metadata.changed.labels = { from, to }`); a no-op records no audit row
- [ ] Workspace/role access is enforced on the target issue (write access), matching `updateIssue`
- [ ] `npm run actions:check` passes

## Notes

Problem being fixed: `issue.update.labels` replaces the whole array, so two
agents (or a person and an agent) editing labels overwrite each other. `labels`
is a Postgres native `String[]` column (`prisma/schema.prisma#Issue.labels`), so
the fix uses atomic set mutation. Audit reuses `ISSUE_UPDATE` because
`server/activity.ts` already renders `changed.labels` ("changed labels from X to
Y").

## Checks

- 2026-09-03 green: npx tsc --noEmit, npx eslint server/issues.ts lib/labels.ts lib/actions/defs/issues.ts, npm run actions:check, npx vitest run, npm run test:integration

## Evidence

- 2026-09-03 .factory/artifacts/F003-F004-C002-labels-transcript.md
