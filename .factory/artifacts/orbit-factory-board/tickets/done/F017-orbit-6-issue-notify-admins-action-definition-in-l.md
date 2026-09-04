---
id: F017
title: ORBIT-6: issue.notify_admins action definition in lib/actions/defs/issues.ts
milestone: M5
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`issue.notify_admins(key, message)` is declared once via `defineAction` in `lib/actions/defs/issues.ts`, delegating to the `notifyAdmins` server action so an agent can escalate a technical blocker to the workspace admins.

## Done when

- [ ] `issueNotifyAdmins` is defined with `defineAction` in `lib/actions/defs/issues.ts`, `name: "issue.notify_admins"`, category `issues`, scopes `["issues:write"]`.
- [ ] Input is `z.object({ key: issueKey, message: z.string().trim().min(1).max(comment-limit).describe(...) })` — message cannot be empty.
- [ ] Its `run` resolves the issue id via `resolveIssueId(key, { write: true })` and calls `notifyAdmins(id, message)` from `server/issues` — no business logic in `run`.
- [ ] `issueNotifyAdmins` is added to the `issueActions` array at the bottom of the file (auto-registered via `lib/actions/defs/index.ts`).
- [ ] `npm run actions:check` passes with the new action registered and scoped (no orphan / unscoped action).
- [ ] The generated surfaces (Bassam tool list, MCP, `/api/v1/actions/*`, `orbit` CLI) know the action.

## Notes

- Follow `issueComment` (defs/issues.ts:425) and `issueMove` (defs/issues.ts:385) as templates.
- Match the `issue.comment` message shape (defs/issues.ts:438): `z.string().trim().min(1)` — no explicit max on the comment; keep `notify_admins`'s message the same so the agent cannot create a notification the server would refuse.
- Key: every agent-facing capability must be an action, never a bespoke API route (docs/AGENT-NATIVE.md).

## Commits

- c8568d7 feat(actions): issue.notify_admins action (F017, ORBIT-6)

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint server/issues.ts lib/notify.ts lib/actions/defs/issues.ts server/issues.integration.test.ts, npm run actions:check, npm run test:integration -- server/issues.integration.test.ts (25 passed)
