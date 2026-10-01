---
id: F048
title: Credentials and access before the handoff
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

Agents get the access they need once, before the handoff, and keep secrets the user gives them in the local credentials file.

## Done when

- [ ] `AGENTS.md` follows D107: on the user's word the agent writes a pasted secret to `.factory/credentials.md`, never prints it, never commits or pushes it.
- [ ] The `grill` skill collects every account step, credential and dev test login before the handoff line, and checks that the access can renew itself.
- [ ] A test proves that `factory create` and `factory init` gitignore `.factory/credentials.md`.
- [ ] A pre-commit hook refuses a commit that stages `.factory/credentials.md`, proved by a test.

## Notes

Risk: high (secrets). Blind verification on its own. Sources: P4, D107.

## Commits

- ee2e5ea F045 F046 B031 F048 F049 C027 One clear agreement with defaults, timeouts, heartbeats and safe secrets
- 97949cc F045 F046 B031 F048 F049 C027 Merge the agreement text; list the pre-commit hook, guard only the root credentials file, shorten the push text

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs
