---
id: M8
title: An agent can read and clear its notifications (ORBIT-9)
requires: [F027, F028]
---

## Goal

An agent sees that it was mentioned, assigned or answered, and clears what it has handled, through two actions that the HTTP API, MCP and the CLI all get from one definition.

## Ships when

- [x] `notification.list` (unread first, newest first, cursor, limit up to 100) and `notification.read` (ids[]) are defined once in `lib/actions/defs/notifications.ts` and delegate to `server/notifications.ts`. No bespoke API route.
- [x] The list returns the notification type, the issue or page it points at, the actor, the text, createdAt and readAt.
- [x] Tests cover both actions, including that a token only sees its own user's notifications.
- [x] Every declared check is green (typecheck, lint, actions:check, unit, integration, next build) on branch `orbit-9-notifications` from `main`.
- [x] Evidence: a CLI transcript of listing and clearing notifications on a local run, under `.factory/artifacts` with the harness ticket id in the filename.

## Parked findings

From the blind verification on 2026-09-04 (.factory/artifacts/verify-M8.md). The ordering and cursor defect became ticket B003 and is fixed. The rest:

- `issue.update --assignee-id null` on the CLI sends the string "null" and hits a foreign key error. Pre-existing CLI parsing.
- An unknown or foreign cursor answers HTTP 500 with code failed. It is a caller error and belongs in a 4xx. `issue.comments` behaves the same today.
- `actor` in `notification.list` carries only the name, no id or email.
- Creating an issue with an assignee sends no ASSIGNED notification. Only a change of assignee on an existing issue does. Pre-existing.
- Round 1 left comments on ENG-12 and their notifications for Bob and Alice in the local dev database.

Proof rounds: 2
