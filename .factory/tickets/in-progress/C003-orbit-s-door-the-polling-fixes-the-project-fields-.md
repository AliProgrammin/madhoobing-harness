---
id: C003
title: Orbit's door: the polling fixes, the project fields and the agent user
milestone: M4
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A machine with a token can see every Orbit ticket that changed since a moment, including a new
comment, knows which repository and staging a project maps to, and shows up as itself.

## Done when

- [ ] `issue.list` accepts `updatedSince` (ISO time) and returns only issues updated after it,
      still newest first, still capped at 200, in the action definition and the query.
- [ ] Adding a comment bumps the issue's `updatedAt`, so a reply is visible to that filter.
- [ ] `issue.comments` accepts a cursor and returns comments after it, so a poller reads only
      new ones.
- [ ] `Project` carries `repoUrl` and `stagingUrl`, both optional, readable and writable through
      the project actions, the API, MCP and the CLI, because those are generated from one
      definition.
- [ ] A workspace named Factory exists with a project named Orbit whose fields point at the Orbit
      repository and its staging URL, and an API token for an agent user scoped to that
      workspace. The user creates the user and the token; the ticket records what it waits on.
- [ ] Every declared check is green: typecheck, lint, actions:check, unit and integration tests,
      build. A test covers each of the three query changes.

## Notes

Orbit lives at `~/Documents/Projects/orbit`, its own repository and CI, not a harness project.
The map of its action layer is `.factory/artifacts/research-orbit.md` in the harness repository:
the gaps with files and lines are numbered 1 to 13 there; this ticket is 2, 3, the comments
cursor, and 10, plus the workspace. The other ten are F017, built by the factory after the bridge
exists. Work on a branch named `factory-door`; commit; do not push and do not deploy.
