---
id: F016
title: ORBIT-6: notifyAdmins server action (For the admins: comment + fan-out)
milestone: M5
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`server/issues.ts` exports `notifyAdmins(issueId, message)` — the business logic the action delegates to — which posts the message as a comment on the issue prefixed `For the admins:` and fans out to the workspace admins.

## Done when

- [ ] `notifyAdmins(issueId: string, message: string)` is exported from `server/issues.ts`, mirrors `addComment`'s shape (caller must have write access via `assertIssueAccess`, message trimmed and non-empty).
- [ ] It creates a comment whose body is the message prefixed `For the admins: ` (TEXT — the only comment kind that exists on `main`; no `kind` column is added).
- [ ] It calls `notifyWorkspaceAdmins` (F015) with `workspaceId` resolved from the issue's project, the actor = `user.id`, and the created comment id.
- [ ] It records an audit entry using `AUDIT_ACTIONS.ISSUE_COMMENT` (the message is posted as a comment; there is no dedicated notify_admins audit action on `main`) and revalidates the issue/project paths, matching `addComment`.
- [ ] `npm run typecheck` — no new types introduced that break the build.

## Notes

- Follow `addComment` (server/issues.ts:401) as the template: `requireUser()`, `assertIssueAccess(user, issueId, { write: true })`, comment creation bumping the issue `updatedAt`, result `{ ok: true }`.
- The action def (F017) delegates here; no business logic lives in `run`.
- Audience wording: the message body is stored once as a comment; the notification body reuses that message text.

## Commits

- 4648353 feat(issues): notifyAdmins server action (F016, ORBIT-6)

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint server/issues.ts lib/notify.ts lib/actions/defs/issues.ts server/issues.integration.test.ts, npm run actions:check, npm run test:integration -- server/issues.integration.test.ts (25 passed)
