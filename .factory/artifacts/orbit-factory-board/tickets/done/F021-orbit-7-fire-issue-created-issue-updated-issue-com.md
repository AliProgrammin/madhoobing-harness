---
id: F021
title: ORBIT-7: fire issue.created, issue.updated, issue.commented and issue.moved from server/issues.ts
milestone: M6
blocked-by: [F019]
waiting-on:
owner: agent
---

## Goal

Every issue create, update, comment and move in `server/issues.ts` fans out to the workspace's webhooks, without ever failing the action when the queue is down.

## Done when

- [ ] `createIssue` calls `enqueueIssueEvent` with event issue.created after its `recordAudit` call.
- [ ] `updateIssue` calls it with event issue.updated and the changed fields, only when at least one field changed, using the same `changed` map the audit entry uses.
- [ ] `addComment` calls it with event issue.commented and { commentId, body }.
- [ ] `moveIssue` calls it with event issue.moved and { from, to }.
- [ ] Each call sits in a try/catch that logs with `logError` and never changes the action's result.
- [ ] `npm run typecheck` and the existing `server/issues.integration.test.ts` suite stay green (no test in that file starts pg-boss, because with no webhook row nothing is enqueued).

## Notes

The actor is `{ id: user.id, name: user.name, email: user.email }` from `requireUser()`. The issue fields come from the row each action already loads.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint on the touched files, npm run actions:check (72 actions, 0 warnings), npm run test:integration -- server/issues.integration.test.ts (20 passed)

## Commits

- 9fc2054 feat(issues): fan issue.created, issue.updated, issue.commented and issue.moved out to webhooks (F021, ORBIT-7)
