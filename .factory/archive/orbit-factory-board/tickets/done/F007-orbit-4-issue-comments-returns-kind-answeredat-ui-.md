---
id: F007
title: ORBIT-4: issue.comments returns kind/answeredAt + UI question and answered marks
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`issue.comments` returns `kind` and `answeredAt`, and the issue detail screen shows a question mark on QUESTION comments and an Answered mark once answered — with no other UI change.

## Done when

- [ ] `IssueComment` type (lib/queries/issues.ts:96) has `kind` and `answeredAt`; `listIssueComments` (at:525) selects and maps them.
- [ ] Both UI `Comment` types (components/issues/issue-comments.tsx:14 and components/issues/issue-detail.tsx:49) have `kind` and `answeredAt`.
- [ ] `issue-comments.tsx` renders a question mark on `kind === "QUESTION"` and an "Answered" mark when `answeredAt` is set; no other change to the component.
- [ ] The detail page (`app/(app)/issues/[key]/page.tsx`, comments include) surfaces both fields.

## Notes

- Two render paths: agent `listIssueComments` → `IssueComment`; UI detail page's `comments: { include: { author } }` maps to the local `Comment` type (already returns all scalar cols, so `kind`/`answeredAt` flow through once typed).
- Only change to the existing comment component is the two marks.

