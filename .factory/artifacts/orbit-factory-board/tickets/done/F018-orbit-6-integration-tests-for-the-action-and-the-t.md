---
id: F018
title: ORBIT-6: integration tests for the action and the two-admins fan-out
milestone: M5
blocked-by: []
waiting-on:
owner: agent
---

## Goal

The action and the fan-out are proven against a real DB: `issue.notify_admins` posts the prefixed comment and notifies exactly the workspace admins, and never a non-admin member.

## Done when

- [ ] Tests live in `server/issues.integration.test.ts` (or a sibling), using the existing fixtures (`createWorkspace`, `createUser`, `addMember`, `createProject`, `createIssue`, `setCurrentUser`).
- [ ] **Action test**: a user calls `notifyAdmins` (server action) on an issue — a `For the admins: <message>` comment row exists and a notification exists for an admin admin recipient with the message as body.
- [ ] **Fan-out to two admins**: with two ADMIN members in the workspace, both receive a notification; the act-ing user (if admin) does not.
- [ ] **Not to a member**: a workspace MEMBER (non-admin) receives no notification.
- [ ] A workspace outsider is denied (throws / `expectDenied`), matching the tenant-isolation pattern.
- [ ] `npm run test:integration` passes; `npm run actions:check` still green.

## Notes

- Fixtures set up at `test/integration/fixtures`; tenant-denial helper `expectDenied` at `test/integration/expect-denied`.
- Existing issue suite already imports `addMember(ws.id, user.id, "ADMIN"|"MEMBER")` for role rows.
- Assert notification rows via `prisma.notification.findMany({ where: { recipientId } })`, and comment rows via `prisma.comment.findMany({ where: { issueId } })`.

## Commits

- 34f686e test(issues): notifyAdmins comment, admin fan-out and tenant denial (F018, ORBIT-6)

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint server/issues.ts lib/notify.ts lib/actions/defs/issues.ts server/issues.integration.test.ts, npm run actions:check, npm run test:integration -- server/issues.integration.test.ts (25 passed)
