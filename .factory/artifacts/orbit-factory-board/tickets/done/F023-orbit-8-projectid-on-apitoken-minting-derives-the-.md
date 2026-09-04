---
id: F023
title: ORBIT-8: projectId on ApiToken, minting derives the workspace, verify and list carry the project
milestone: M7
blocked-by: []
waiting-on:
owner: agent
---

## Goal

An `ApiToken` can carry a `projectId`; minting a token for a project pins it to that project's workspace, and a verified token exposes the pin so every token surface can enforce it.

## Done when

- [ ] `ApiToken.projectId` (nullable, relation to `Project`, cascade on project delete, indexed) exists in `prisma/schema.prisma` with a migration under `prisma/migrations/`, and `npx prisma migrate diff --from-url DATABASE_URL --to-schema-datamodel` reports no difference after `migrate deploy`.
- [ ] `createToken` in `lib/api-tokens.ts` accepts `projectId`. It loads the project; a missing project is refused. `workspaceId` becomes the project's workspace; a `workspaceId` that differs from the project's workspace is refused.
- [ ] `VerifiedToken` and `verifyToken` carry `projectId`; `ApiTokenSummary` and `listTokens` carry `projectId` and `project: { key, name } | null`.
- [ ] `lib/api-auth.ts` passes `projectId` into the actor next to `workspaceId`, and `Actor` in `lib/actor-context.ts` has `projectId?: string`.
- [ ] Unit tests in `lib/api-tokens.test.ts`: a project token derives its workspace from the project; a mismatched workspace is refused; a missing project is refused; `verifyToken` returns the projectId.
- [ ] `npm run typecheck`, `npx vitest run lib/api-tokens.test.ts` and `npx eslint` on the touched files are green.

## Notes

Template: the `workspaceId` pin added in migration `20260729135511_workspace_scoped_api_tokens`. Write the migration by hand with a timestamp directory like the others. Never run `prisma migrate reset`, `migrate dev` or `migrate diff` with a shadow database against the dev database.

## Checks

- 2026-09-03 green: npm run typecheck, npx vitest run lib/api-tokens.test.ts (28 passed), npx eslint on the touched files, npx prisma migrate deploy (applied 20260904010000_project_scoped_api_tokens)

## Commits

- 9b76c7f feat(tokens): projectId on ApiToken, pinned to the project's workspace (F023, ORBIT-8)
