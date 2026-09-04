---
id: F012
title: ORBIT-5: board shows the two waiting columns after IN_PROGRESS; filter and badge know them
milestone: M4
blocked-by: [F011]
waiting-on:
owner: agent
---

## Goal

The kanban board renders WAITING_ON_REQUESTER and WAITING_ON_ADMIN as columns immediately after IN_PROGRESS, and the status badge + status dropdown/filter know them — styled from the same `STATUS_META` as the other columns.

## Done when

- [ ] `components/board/kanban-board.tsx` `BOARD_COLUMNS` is `["TODO","IN_PROGRESS","WAITING_ON_REQUESTER","WAITING_ON_ADMIN","IN_REVIEW","DONE"]` (drag onto either waiting column calls `moveIssue` with that status).
- [ ] `components/issues/issue-badges.tsx` `IssueStatus` type, `STATUS_META`, and `STATUS_ORDER` include both waiting statuses with a distinct dot + className in the same palette as the others; labels read "Waiting on Requester" and "Waiting on Admin".
- [ ] The status badge (`StatusBadge`) renders the two waiting statuses with their labels.
- [ ] The status filter/dropdown (issue-detail status `Select` over `STATUS_ORDER`, and the `issue.list` filter) shows the two waiting statuses.
- [ ] Platform surfaces that derive from the status list stay in sync: `lib/queries/sprints.ts` `BOARD_STATUSES`, `lib/queries/projects.ts` `ISSUE_STATUSES`, and the `project.get` / `issue.list` action summaries that enumerate statuses.
- [ ] Existing board behavior is unchanged for non-waiting statuses.

## Notes

- kanban-board.tsx:22 `BOARD_COLUMNS`; column header uses `STATUS_META[status].dot` + `.label` (kanban-board.tsx:127-133). Inserting into `BOARD_COLUMNS` is the whole column change — style comes from `STATUS_META`.
- issue-badges.tsx:15 `IssueStatus`, :35 `STATUS_META`, :46 `STATUS_ORDER`. `StatusBadge` at :48. `isOverdue` only special-cases `DONE`, so waiting statuses stay open — correct.
- issue-detail.tsx:295-310 status `Select` iterates `STATUS_ORDER`.
- Pick colors distinct from blue (in-progress) / amber (in-review), e.g. a violet family for "waiting".

