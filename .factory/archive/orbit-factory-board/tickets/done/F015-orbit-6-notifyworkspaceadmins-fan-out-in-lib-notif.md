---
id: F015
title: ORBIT-6: notifyWorkspaceAdmins fan-out in lib/notify.ts
milestone: M5
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`lib/notify.ts` exports `notifyWorkspaceAdmins` that notifies every member with the admin role in a given workspace about an issue, reusing the private `createNotification` helper.

## Done when

- [ ] `notifyWorkspaceAdmins({ issue, message, actorId, workspaceId })` is exported from `lib/notify.ts`, next to the other fan-out functions.
- [ ] It queries the `WorkspaceMember` rows with `role: "ADMIN"` for `workspaceId` and creates one notification per admin who is still a workspace member.
- [ ] The acting user is excluded from the fan-out (no self-notification).
- [ ] Each notification reuses the existing `createNotification` and uses an existing `NotificationType` (decided: `COMMENTED`), with the message as `body` and a URL pointing at the issue. No change to `server/notifications.ts` or the `NotificationType` enum.

## Notes

- `createNotification` is private (`lib/notify.ts:59`); `notifyWorkspaceAdmins` lives in the same file so it can reuse it without exporting the private helper.
- Fan-out convention: `filterWorkspaceMembers` already exists to drop members who left; admin rows with `role: "ADMIN"` are by definition members, but exclude the actor explicitly.
- Workspace member role enum is `WorkspaceRole { ADMIN, MEMBER }` (prisma/schema.prisma:82).
- Reads `Comments`/notifications target: `issueId` + `commentId` so the `/notifications` page links back to the issue/comment.

## Checks

- 2026-09-03 green: npm run typecheck
- 2026-09-03 green: npm run typecheck, npx eslint server/issues.ts lib/notify.ts lib/actions/defs/issues.ts server/issues.integration.test.ts, npm run actions:check, npm run test:integration -- server/issues.integration.test.ts (25 passed)
