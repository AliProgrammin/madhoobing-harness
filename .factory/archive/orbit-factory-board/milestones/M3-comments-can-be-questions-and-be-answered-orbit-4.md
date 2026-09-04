---
id: M3
title: Comments can be questions, and be answered (ORBIT-4)
requires: [F005, F006, F007, F008]
---

## Goal

An agent can mark a comment as a question and mark a question comment as answered, and the UI shows which comments are questions and which are answered, so an agent-driven back-and-forth on an issue is distinguishable from plain remarks.

## Ships when

- `Comment` has a `kind` (TEXT or QUESTION, default TEXT) and a nullable `answeredAt`, added by a Prisma migration in the style of the others.
- `issue.comment` accepts an optional `kind`.
- `issue.answer(commentId)` sets `answeredAt` on a QUESTION comment and refuses to answer a TEXT comment.
- `issue.comments` returns both `kind` and `answeredAt` for every comment.
- A QUESTION comment shows a small question mark, and an "Answered" mark once `answeredAt` is set, in `issue-comments` / `issue-detail`; nothing else changes on the screen.
- All declared checks are green: typecheck, lint, actions:check, unit, integration, next build.
- Branch `orbit-4-questions` from `main`; commit contains only the feature (no `.factory/`, no harness files); branch pushed; no deploy.

- [ ] 
