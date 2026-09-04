---
id: F024
title: ORBIT-8: a project-scoped actor is refused outside its project in lib/actor-context.ts, lib/authz.ts and the list queries
milestone: M7
blocked-by: [F023]
waiting-on:
owner: agent
---

## Goal

A token pinned to a project acts only on the issues, comments, attachments and sprints of that project. Everything else is refused with the same `ForbiddenError` the guards use today, so every generated surface (HTTP, MCP, CLI) inherits it.

## Done when

- [ ] `lib/actor-context.ts` exports `pinnedProjectId()` next to `getActor`.
- [ ] `lib/authz.ts`: `assertIssueAccess`, `assertSprintAccess` and `assertProjectAccess` throw `ForbiddenError("This token is scoped to one project.")` when the object's project is not the pinned project. `assertSpaceAccess` and `assertPageAccess` throw the same error whenever a project is pinned, because a page belongs to a space, not to a project. Attachments inherit through `lib/attachments-core.ts`.
- [ ] `lib/roles.ts`: `assertWorkspaceAdmin` and `requireCurrentWorkspaceAdmin` throw the same error when a project is pinned, so admin, webhook and portfolio actions refuse a project token.
- [ ] List and search reads narrow to the pinned project instead of the workspace: `listIssues` without a project key, `listProjects`, `search`, `searchMentionTargets` (issues only, no people or pages outside the project as far as they belong to one; people stay workspace members), and `listPortfolio` / `listStages` refuse. Creating a project or a space refuses (server/projects.ts, server/pages.ts).
- [ ] `issue.create` for another project is refused through `assertProjectAccess`; check `createIssue` reaches it.
- [ ] `npm run typecheck`, `npx eslint` on the touched files, `npm run actions:check` and the existing `lib/actions/admin.integration.test.ts` and `server/issues.integration.test.ts` are green.

## Notes

Assumption, stated because nobody is at the keyboard: pages are denied to a project token. The data model has no page-to-project link; only IssueDocLink ties a page to an issue. The alternative (pages linked to the project's issues) is recorded as a question for the user. People in mention search stay workspace members: assigning work needs them.

## Checks

- 2026-09-03 green: npm run typecheck
- 2026-09-03 green: npx eslint on the touched files
- 2026-09-03 green: npm run actions:check (69 actions, 0 warnings)
- 2026-09-03 green: npm run test:integration -- lib/actions/admin.integration.test.ts server/issues.integration.test.ts (28 passed)

## Commits

- 48076b3 feat(tokens): a project-pinned token is refused outside its project (F024, ORBIT-8)
