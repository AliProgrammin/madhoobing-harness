---
id: F027
title: ORBIT-9: notification.list and notification.read actions, defined once, on the notifications scopes
milestone: M8
blocked-by: []
waiting-on:
owner: agent
---

## Goal

An agent lists its own notifications, unread first and newest first, with a cursor and a limit, and marks a set of them read, through two actions defined once.

## Done when

- [ ] `lib/actions/scopes.ts` has `notifications:read` and `notifications:write` with labels. The token dialog groups them by itself. `docs/AGENT-NATIVE.md` names them in its scope line.
- [ ] `ActionCategory` in `lib/actions/define.ts` has `notifications`.
- [ ] `server/notifications.ts` exports `queryNotifications({ cursor, limit })`: the caller's own rows, unread first, then newest first, `limit` clamped to 1..100 with a default of 20, `cursor` = the id of the last notification already seen. Each row carries id, type, title, body, url, issueKey (or null), pageId (or null), actor { name } or null, createdAt and readAt. The result carries `nextCursor` when a next page exists. An unknown cursor is an error.
- [ ] `server/notifications.ts` exports `markNotificationsRead(ids)`: marks read only rows that belong to the caller and are unread, and returns `{ ok: true, marked: <count> }`. Ids of other users are ignored, never an error.
- [ ] `lib/actions/defs/notifications.ts` defines `notification.list` (readOnly, scopes `notifications:read`, input cursor and limit) and `notification.read` (scopes `notifications:write`, input `ids` 1..100), each `run` delegating to the server function. `notificationActions` is registered in `lib/actions/defs/index.ts`.
- [ ] `npm run typecheck`, `npx eslint` on the touched files and `npm run actions:check` are green with zero warnings for the new actions.

## Notes

Templates: `issue.comments` in `lib/actions/defs/issues.ts` for the cursor field, `listIssueComments` in `lib/queries/issues.ts` for the cursor query shape. Existing `listNotifications`, `markNotificationRead` and `markAllNotificationsRead` stay for the UI. Existing tokens do not carry the new scopes; a token with `admin` passes, and a person re-mints a token to add them.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint on the touched files, npm run actions:check (71 actions, 0 warnings)

## Commits

- 9496cdf feat(notifications): notification.list and notification.read actions (F027, ORBIT-9)
