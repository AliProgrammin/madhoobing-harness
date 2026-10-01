---
id: F049
title: Cooler laptop and fewer tokens
milestone: M12
blocked-by: []
waiting-on:
owner: agent
---

## Goal

The harness keeps laptop load and token use low, and names no model.

## Done when

- [ ] `AGENTS.md` sets the defaults: checks under `nice`, capped test workers, one heavy check at a time, the full suite only at a boundary.
- [ ] `AGENTS.md` says each agent deletes its own build folders and test databases when it ends.
- [ ] `AGENTS.md` follows D109: the orchestrator picks each subagent's model and effort; `grep` finds no model name in the shipped templates' rules, skills or hooks.
- [ ] The `verify` skill and the engine stop a third proof round on one ticket, proved by a test where the engine is involved.

## Notes

Sources: P5, P6, Agentic-lab D197, D109.
