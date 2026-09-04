---
id: B003
title: ORBIT-9: read notifications sort by readAt and the cursor skips and repeats rows
milestone: M8
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`notification.list` returns unread rows newest first, then read rows newest first, and a cursor walk with any limit visits every row once.

## Done when

- [ ] With read rows whose readAt order differs from their createdAt order, the list puts the unread rows first, newest first, then the read rows newest by createdAt first.
- [ ] A cursor walk with limit 1 over seven mixed rows returns every row once and ends with `nextCursor` null. A test in `server/notifications.integration.test.ts` proves it.
- [ ] `npm run test:integration -- server/notifications.integration.test.ts`, typecheck and lint are green.

## Notes

Found by the blind verification of M8 (.factory/artifacts/verify-M8.md): `queryOrder` sorted on the readAt value, so read rows came oldest-read first, while `afterCursor` compared createdAt. Predicate and sort disagreed.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint server/notifications.ts server/notifications.integration.test.ts, npm run test:integration -- server/notifications.integration.test.ts (5 passed, cursor walk at limits 1, 2 and 4)

## Commits

- ba712ce fix(notifications): read rows newest first and a cursor that visits each row once (B003, ORBIT-9)
