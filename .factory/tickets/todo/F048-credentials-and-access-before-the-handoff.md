---
id: F048
title: Credentials and access before the handoff
milestone: M12
blocked-by: []
waiting-on:
owner: agent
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
