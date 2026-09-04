---
id: F028
title: ORBIT-9: integration tests: own notifications only, order, cursor, read marks only own ids, scope gate
milestone: M8
blocked-by: [F027]
waiting-on:
owner: agent
---

## Goal

Real-database tests prove both actions, and that a token sees only its own user's notifications.

## Done when

- [ ] Tests live in `server/notifications.integration.test.ts`, seeding rows with `prisma.notification.create` and running through `executeAction` inside `runAsActor` with a scoped token where the scope gate matters.
- [ ] Own only: user A with three notifications and user B with two; A's `notification.list` returns A's three, never B's.
- [ ] Order: with two read and two unread rows of mixed ages, the list returns the unread pair first, each pair newest first.
- [ ] Cursor and limit: with five rows and limit 2, three calls walk all five without repeats, and the last call has no `nextCursor`. An unknown cursor is refused.
- [ ] Read: `notification.read` with two of A's ids and one of B's marks A's two and reports `marked: 2`; B's row stays unread. A second call reports `marked: 0`.
- [ ] Scope gate: a token with `issues:read` only gets `forbidden_scope` on `notification.list`; a token with `notifications:read` gets `forbidden_scope` on `notification.read`.
- [ ] `npm run test:integration` passes.

## Notes

Fixtures in `test/integration/fixtures.ts`; the actor pattern in `lib/actions/admin.integration.test.ts`.

## Checks

- 2026-09-03 green: npm run test:integration -- server/notifications.integration.test.ts (5 passed), npx eslint server/notifications.integration.test.ts

## Commits

- 3508e8d test(notifications): own rows only, order, cursor, bulk read, scope gate (F028, ORBIT-9)
