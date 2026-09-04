---
id: F020
title: ORBIT-7: webhook.create, webhook.list, webhook.delete actions, admin only
milestone: M6
blocked-by: [F019]
waiting-on:
owner: agent
---

## Goal

A workspace admin, on any surface, can register, list and remove webhooks of the current workspace through three actions defined once in `lib/actions/defs/webhooks.ts`.

## Done when

- [ ] `server/webhooks.ts` exports `createWebhook({ url, events })`, `listWebhooks()` and `deleteWebhook(id)`. Each starts with `requireCurrentWorkspaceAdmin()` from `lib/roles.ts`, so a member is refused with the forbidden error and a workspace-pinned token cannot reach another workspace.
- [ ] `createWebhook` validates url (https or http, absolute) and events (non-empty subset of `WEBHOOK_EVENTS`), generates the secret, and returns { id, url, events, secret }. The secret is returned here and nowhere else.
- [ ] `listWebhooks` returns the workspace's rows without the secret: id, url, events, active, createdBy name, lastDeliveryAt, lastDeliveryStatus, lastDeliveryOk, lastDeliveryError, createdAt.
- [ ] `deleteWebhook(id)` deletes only a row of the current workspace. A row of another workspace is not found.
- [ ] Audit entries `webhook.create` and `webhook.delete` are recorded with `recordAudit`, constants added to `AUDIT_ACTIONS`.
- [ ] `lib/actions/defs/webhooks.ts` defines `webhook.create`, `webhook.list` (readOnly) and `webhook.delete` (destructive) with category `webhooks`, scopes `["admin"]`, described fields and examples. `webhookActions` is registered in `lib/actions/defs/index.ts`. `ActionCategory` in `lib/actions/define.ts` gains `webhooks`.
- [ ] `cli/skill/SKILL.md` names the three webhook actions in the sentence about administration needing the admin scope.
- [ ] `npm run actions:check` passes with zero warnings for the new actions.

## Notes

Follow `lib/actions/defs/admin.ts` and `server/workspaces.ts` (`addWorkspaceMember`) as the templates: admin scope plus a real server-side admin check. Deleting is destructive, so mark it `destructive: true` like `issue.delete`.
No UI is built for webhooks. The Orbit ticket asks for actions only. Agents reach it through Bassam, MCP, the HTTP API and the CLI. A settings page is a parked finding, not part of this milestone.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint on the touched files, npm run actions:check (72 actions, 0 warnings), npm run test:integration -- server/issues.integration.test.ts (20 passed)

## Commits

- 5a1917c feat(webhooks): webhook.create, webhook.list and webhook.delete actions, admin only (F020, ORBIT-7)
