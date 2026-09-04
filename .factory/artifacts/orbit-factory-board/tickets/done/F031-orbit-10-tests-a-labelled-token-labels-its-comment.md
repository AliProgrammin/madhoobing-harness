---
id: F031
title: ORBIT-10: tests: a labelled token labels its comment and issue, an unlabelled one does not, the label is read-only through the API
milestone: M9
blocked-by: [F030]
waiting-on:
owner: agent
---

## Goal

Real-database tests prove the label end to end on the agent surface.

## Done when

- [ ] Tests live in `lib/actions/agent-label.integration.test.ts`, run through `executeAction` inside `runAsActor` with `agentName` on the actor, the way `lib/actions/admin.integration.test.ts` does.
- [ ] A labelled token: `issue.comment` stores `authorLabel` and `issue.comments` returns it; `issue.create` stores `reporterLabel` and `issue.get` returns it; `attachment.create` stores `uploaderLabel`.
- [ ] An unlabelled token and a cookie session store null, and `issue.comments` returns `authorLabel: null`.
- [ ] Read-only: `issue.comment` called with an extra `authorLabel` field from an unlabelled token stores null; `issue.update` has no label field, so passing `reporterLabel` leaves the row unchanged.
- [ ] `npm run test:integration` passes.

## Notes

Fixtures in `test/integration/fixtures.ts`. `attachment.create` needs the S3 mock from `test/integration/setup.ts`, which is already global.

## Checks

- 2026-09-03 green: npm run test:integration -- lib/actions/agent-label.integration.test.ts (5 passed), npx eslint lib/actions/agent-label.integration.test.ts

## Commits

- 5c47867 test(agent-label): a labelled token labels its comment, issue and attachment; unlabelled stays null; label is read-only (F031, ORBIT-10)
