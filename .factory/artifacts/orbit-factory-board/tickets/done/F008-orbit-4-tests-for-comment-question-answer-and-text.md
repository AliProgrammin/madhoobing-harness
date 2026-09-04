---
id: F008
title: ORBIT-4: tests for comment question/answer and TEXT refusal
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Automated tests prove the question/answer behavior, the refusal, and that comments return both new fields.

## Done when

- [ ] Integration test: `issue.comment` with `kind: "QUESTION"` stores kind QUESTION; answeredAt stays null.
- [ ] Integration test: `issue.answer` on that comment sets `answeredAt`; the comment (via `issue.comments`) shows kind QUESTION and a non-null answeredAt.
- [ ] Integration test: `issue.answer` on a TEXT comment returns `{ error }` (TEXT refusal) and leaves answeredAt null.
- [ ] Integration test: `issue.answer` on a missing comment returns `{ error }`.
- [ ] Integration test: a non-member (or read-only) caller is denied `issue.answer`.
- [ ] All declared checks green: typecheck, lint, actions:check, unit, integration, next build.

## Notes

- Conventions: server/issues.integration.test.ts, lib/queries/issues.integration.test.ts, fixtures in test/integration/fixtures.ts, `expectDenied` in test/integration/expect-denied.ts, `setCurrentUser` from @/test/integration/setup.
- Create question comments via the `issue.comment` action (with kind), not direct prisma, to test the full path.

