---
id: F049
title: Cooler laptop and fewer tokens
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The harness keeps laptop load and token use low, and names no model.

## Done when

- [ ] `AGENTS.md` sets the defaults: checks under `nice`, capped test workers, one heavy check at a time, the full suite only at a boundary.
- [ ] `AGENTS.md` says each agent deletes its own build folders and test databases when it ends.
- [ ] `AGENTS.md` follows D109: the orchestrator picks each subagent's model and effort; `grep` finds no model name in the shipped templates' rules, skills or hooks.
- [ ] The `verify` skill limits a ticket and a milestone to two proof-fix rounds.

## Notes

Sources: P5, P6, Agentic-lab D197, D109.

Scope change 2026-10-01: the engine keeps no proof-round state, so the limit lives in the `verify` skill only. Adding round tracking to the engine adds state for a rule an agent already follows from the skill.

## Commits

- ee2e5ea F045 F046 B031 F048 F049 C027 One clear agreement with defaults, timeouts, heartbeats and safe secrets
- 97949cc F045 F046 B031 F048 F049 C027 Merge the agreement text; list the pre-commit hook, guard only the root credentials file, shorten the push text

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs
