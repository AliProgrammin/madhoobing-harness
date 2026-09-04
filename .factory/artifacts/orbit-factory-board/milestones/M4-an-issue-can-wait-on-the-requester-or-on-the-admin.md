---
id: M4
title: An issue can wait on the requester or on the admin (ORBIT-5)
requires: [F010, F011, F012, F013]
---

## Goal

An issue can record that it is waiting — either on the person who raised it (WAITING_ON_REQUESTER) or on an admin (WAITING_ON_ADMIN) — and that state is visible on the board, in the status badge and filter, and movable through `issue.update` and `issue.move`, so an agent-driven flow can say "who this issue waits on".

## Ships when

- `IssueStatus` enum gains `WAITING_ON_REQUESTER` and `WAITING_ON_ADMIN`, added by a Prisma migration in the style of the others. Existing issues are untouched (no data backfill; default stays BACKLOG).
- `issue.update` and `issue.move` accept both new statuses.
- The kanban board (`existing board component`) renders the two statuses as columns immediately after IN_PROGRESS, styled from the same `STATUS_META` as the others.
- The status badge and the status filter/dropdown know the two new statuses (they appear in `STATUS_META` / `STATUS_ORDER` / the shared `ISSUE_STATUSES` consts).
- Platform surfaces that derive from the status list (sprint board columns, project issue counts, `issue.list` filter docs) stay in sync.
- All declared checks are green: typecheck, lint, actions:check, unit, integration, next build.
- Branch `orbit-5-waiting` from `main`; commit contains only the feature (no `.factory/`, no harness files); branch pushed; no deploy.

## Evidence (F014)

- CLI transcript on a local run moving an issue into and out of both waiting statuses.
- Screenshot of the board showing the two columns (or a query test if the board has no component-test infra).
Both under `.factory/artifacts/` with the ticket id in the filename.

- [x] F014 evidence produced: `F014-orbit5-waiting-transcript.md`, `F014-orbit5-board-waiting-columns-full.png` (columns rendered between In Progress and In Review, holding ENG-174/ENG-175).

## Verification (blind, proof round 1)

Independent verify agent ran against the requirements only. Result: all 6 requirements PASS, overall "ships".
- Enum order/migration correct; default stays BACKLOG; no data change.
- defs + server both list the two statuses; update/move accept them.
- Board columns between IN_PROGRESS and IN_REVIEW; badge/filter labels "Waiting on Requester"/"Waiting on Admin".
- sprints.ts + projects.ts in sync.
- Integration tests cover in/out of both statuses, issue.update, and query grouping.
- Checks green: typecheck 0, lint 0 errors, actions:check 69/0, unit 370, integration 211, build ok.

## Parked findings

None. Proof rounds: 1