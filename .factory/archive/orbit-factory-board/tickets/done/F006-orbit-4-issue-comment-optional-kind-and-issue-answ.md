---
id: F006
title: ORBIT-4: issue.comment optional kind and issue.answer action
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`issue.comment` can create a question comment, and a new `issue.answer` action marks a question comment answered while refusing to answer a plain comment.

## Done when

- [ ] `issue.comment` input gains an optional `kind` (`TEXT` or `QUESTION`, default `TEXT`); run passes it to `addComment`.
- [ ] `addComment` in server/issues.ts accepts an optional `kind` (default TEXT) and stores it.
- [ ] New action `issue.answer` (scopes `issues:write`) with input `{ commentId }`; run resolves the comment, asserts write access on its issue, sets `answeredAt`, and returns `{ ok: true }`.
- [ ] `issue.answer` refuses a TEXT comment (and a missing comment) with `{ error }`, leaving `answeredAt` null.
- [ ] `issue.answer` records an audit row (`issue.answer`) and renders in the issue activity timeline as "answered a question".

## Notes

- `addComment` at server/issues.ts:393. `issue.answer` server fn is a new `answerIssueComment(commentId)` beside it.
- Action defs in lib/actions/defs/issues.ts; `issue.comment` at:417, `issue.answer` added near it and registered in `issueActions`.
- Audit: add `ISSUE_ANSWER: "issue.answer"` to AUDIT_ACTIONS (lib/audit.ts), add a `formatMessage` case in server/activity.ts.
- Do not bump issue `updatedAt` — answering only changes comment state, invisible except the marks.

