---
id: F029
title: ORBIT-10: agentName on ApiToken, set when minting, carried by the actor
milestone: M9
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A token can carry an agent name, set when it is minted on the settings page, and every token-authenticated call carries that name on the actor.

## Done when

- [ ] `ApiToken.agentName` (nullable, max 80 after trim) exists in `prisma/schema.prisma`, together with `Comment.authorLabel`, `Issue.reporterLabel` and `Attachment.uploaderLabel` (all nullable text), with one migration under `prisma/migrations/`.
- [ ] `createToken` in `lib/api-tokens.ts` accepts `agentName`; `verifyToken` returns it; `ApiTokenSummary` and `listTokens` carry it.
- [ ] `Actor` in `lib/actor-context.ts` has `agentName?: string`, `lib/api-auth.ts` sets it from the verified token, and `agentLabel()` in `lib/actor-context.ts` returns the acting token's agent name or null.
- [ ] `createApiToken` in `server/api-tokens.ts` accepts `agentName` (trimmed, optional, max 80) and records it in the audit metadata. The create dialog has an "Agent name" field under Name with help text, and the token list shows the agent name under the token name.
- [ ] Unit tests in `lib/api-tokens.test.ts`: `createToken` persists `agentName`; `verifyToken` returns it.
- [ ] `npm run typecheck`, `npx eslint` on the touched files and `npx vitest run lib/api-tokens.test.ts` are green.

## Notes

Template: the `projectId` and `workspaceId` pins on the same rows and types. Write the migration by hand with a timestamp directory. Never run `prisma migrate reset`, `migrate dev` or `migrate diff` with a shadow database against the dev database.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint on the touched files, npx vitest run lib/api-tokens.test.ts (26 passed), npx prisma migrate deploy (applied 20260904020000_agent_name_labels)

## Commits

- 1662a68 feat(tokens): agentName on ApiToken, set when minting, carried by the actor (F029, ORBIT-10)
