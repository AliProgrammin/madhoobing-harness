---
id: F013
title: ORBIT-5: integration tests for moving into/out of both waiting statuses and the board/query grouping
milestone: M4
blocked-by: [F011, F012]
waiting-on:
owner: agent
---

## Goal

The waiting statuses are proven end-to-end: an agent action moves an issue in and out of both statuses, and the board/query groups them correctly.

## Done when

- [ ] An integration test (`server/issues.integration.test.ts`) moves an issue into WAITING_ON_REQUESTER via `moveIssue`, confirms the persisted status, then moves it out again.
- [ ] A test does the same for WAITING_ON_ADMIN.
- [ ] A test uses the `issue.update` action to set a waiting status and back, confirming the transition works through the action.
- [ ] A query/board-grouping test confirms a waiting issue lands in its own column group (the sprint board `getSprintBoard` `BOARD_STATUSES`, or the kanban `BOARD_COLUMNS` grouping) — a query test is sufficient because no board component test exists.
- [ ] `npm run actions:check` passes, and `npm run test:integration` for the issue suite is green.

## Notes

- No KanbanBoard component test exists (verified: no `*.test.tsx`, base vitest is node env). Per the task, "a query test is enough".
- `getSprintBoard` (`lib/queries/sprints.ts:102`) groups into `BOARD_STATUSES` columns, so asserting a WAITING_ON_REQUESTER issue appears as its own column verifies the grouping.
- Integration tests run against `orbit_test` via `npx vitest run --config vitest.integration.config.ts`; helpers `createUser/createWorkspace/createProject/createIssue` and `setCurrentUser` already exist in `server/issues.integration.test.ts`.

