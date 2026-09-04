---
id: F011
title: ORBIT-5: issue.update and issue.move accept the two waiting statuses
milestone: M4
blocked-by: [F010]
waiting-on:
owner: agent
---

## Goal

Agents can set an issue to WAITING_ON_REQUESTER or WAITING_ON_ADMIN through the two issue actions.

## Done when

- [ ] `server/issues.ts` `ISSUE_STATUSES` includes `WAITING_ON_REQUESTER` and `WAITING_ON_ADMIN` (this types `moveIssue` and validates `createSchema` / `updateSchema`).
- [ ] `lib/actions/defs/issues.ts` `ISSUE_STATUSES` includes both (this drives `issue.update.status`, `issue.move.status`, and `issue.list` status filter).
- [ ] `issue.update --key <KEY> --status WAITING_ON_REQUESTER` and `--status WAITING_ON_ADMIN` succeed.
- [ ] `issue.move --key <KEY> --status WAITING_ON_REQUESTER` and `--status WAITING_ON_ADMIN` succeed and persist `boardOrder`.
- [ ] Moving into and back out of both statuses is audited (a status-change audit row records the from→to).
- [ ] No bespoke API route is added — only the `defineAction` declarations and the server functions.

## Notes

- `server/issues.ts:15` `ISSUE_STATUSES`; `server/issues.ts:372` `moveIssue(id, status, boardOrder)`.
- `lib/actions/defs/issues.ts:22` `ISSUE_STATUSES`; `issueMove` at :377 (status field :388); `issueUpdate` at :233 (status field :251); `issue.list` filter at :126.
- Both consts must stay in the same order: `BACKLOG, TODO, IN_PROGRESS, WAITING_ON_REQUESTER, WAITING_ON_ADMIN, IN_REVIEW, DONE`.

