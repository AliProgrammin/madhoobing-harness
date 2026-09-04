---
id: F026
title: ORBIT-8: integration tests: a project token reads and writes its project, is refused elsewhere, a workspace token reaches both
milestone: M7
blocked-by: [F024]
waiting-on:
owner: agent
---

## Goal

Real-database tests prove the pin on the agent surface: a project token reads and writes its own project, is refused on another project's issue, and a workspace token still reaches both.

## Done when

- [ ] Tests live in `lib/actions/project-token.integration.test.ts`, run through `executeAction` inside `runAsActor({ ..., workspaceId, projectId })`, the way `lib/actions/admin.integration.test.ts` does.
- [ ] A project token: `issue.get`, `issue.comment`, `issue.update` and `issue.list` on its own project succeed; `issue.list` without a project key returns only its project's issues; `project.list` returns only its project.
- [ ] The same token on the other project's issue: `issue.get`, `issue.comment` and `issue.create` return `{ ok: false, code: "denied" }` with the scoped-token message, and nothing is written.
- [ ] A page read (`page.get` or the page action that exists) with a project token is denied; a workspace-admin action (`user.list`) with a project token and the admin scope is denied.
- [ ] A workspace token (no projectId) reads an issue in both projects.
- [ ] `npm run test:integration` passes.

## Notes

Fixtures: `createWorkspace`, `createUser`, `addMember`, `createProject`, `createIssue`, `createSpace`, `createPage` in `test/integration/fixtures.ts`.

## Checks

- 2026-09-03 green: npm run test:integration -- lib/actions/project-token.integration.test.ts (5 passed), npx eslint lib/actions/project-token.integration.test.ts

## Commits

- 2676d92 test(tokens): a project token reads and writes its project, is refused elsewhere, a workspace token reaches both (F026, ORBIT-8)
