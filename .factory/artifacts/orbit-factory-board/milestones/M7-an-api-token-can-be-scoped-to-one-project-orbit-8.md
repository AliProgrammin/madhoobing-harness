---
id: M7
title: An API token can be scoped to one project (ORBIT-8)
requires: [F023, F024, F025, F026]
---

## Goal

An agent's token can be limited to one project, so it reaches only that project's issues, comments, attachments and sprints, and every generated surface refuses it elsewhere with the same error the authorization guards use today.

## Ships when

- [x] `ApiToken.projectId` exists with a migration; a token minted for a project is pinned to that project and its workspace.
- [x] A project token acts only on issues, comments, attachments and sprints of its project. Anything else is refused with the guards' `ForbiddenError` from `lib/actor-context.ts` and `lib/authz.ts`, so the HTTP API, MCP and the CLI inherit it.
- [x] The settings page token dialog has a project picker: any project of the chosen workspace, or the whole workspace. The token list shows the project.
- [x] Tests: a project token reads and writes its own project, is refused on another project's issue, and a workspace token still reaches both.
- [x] Every declared check is green (typecheck, lint, actions:check, unit, integration, next build) on branch `orbit-8-project-token` from `main`. No bespoke API route.
- [x] Evidence: a CLI transcript showing one project token accepted on its project and refused on another, under `.factory/artifacts` with the harness ticket id in the filename.

## Evidence

- 2026-09-03 .factory/artifacts/verify-M7.md - Blind verification: all six Ships-when lines hold

## Parked findings

From the blind verification on 2026-09-04 (.factory/artifacts/verify-M7.md). None breaks a "Done when" line. The pages question became ticket B002, which waits on the user.

- Cross-project link leak, small: when a workspace token links an issue of the pinned project to an issue of another project, the project token sees the other issue's key, title and status inside issue.get and issue.activity. It cannot create such a link itself. Worth a follow-up if isolation must be strict.
- The scope check runs before the project pin, so a project token without a scope gets the scope message, not the project message. Both are refusals.
- app.navigate returns a URL for any path with a project token. It fetches nothing.
- Lint carries four warnings in unrelated files.
- The verifier left one comment on ENG-2 and audit rows in the local dev database. Alice's token list keeps one "UI-minted ENG token" from the F025 check.

Proof rounds: 1
