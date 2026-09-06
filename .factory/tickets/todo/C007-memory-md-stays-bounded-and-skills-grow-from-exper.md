---
id: C007
title: memory.md stays bounded and skills grow from experience
milestone: 
blocked-by: []
waiting-on: A product decision: the memory.md design (generated index at the top, body below, superseded entries leave the index) and the project-skill rule (proposed skills in the project, trusted when the user lists them, with or without a one-run check). Discussed on 2026-09-05; the user has not answered yet.
owner: agent
---

## Goal

A project's memory.md stays short enough to read every session without losing a decision's reason, and a repeated fix or workflow becomes a reviewed skill instead of a memory line.

## Done when

- [x] The research note `.factory/artifacts/research-agent-memory-2026-09-05.md` exists and names how Hermes Agent and two other systems bound memory and create skills, with sources.
- [ ] One memory design is chosen with the user and recorded in memory.md: a size rule, a consolidation rule an agent can run alone, and where history goes.
- [ ] One skill-creation rule is chosen with the user: the trigger, the format, and how a person reviews a new skill before it is trusted.
- [ ] Both rules are written into the template agreement or skills, with a CLI check or hook where a rule can be measured, and `npm test` is green.

## Notes

From the user on the M7 plan review, 2026-09-05: memory.md must not grow without bound; they want to understand self-healing and memory and skill creation as Hermes AI agent does it, and to research it. Research runs first; the design is grilled with the user after the note lands. Not part of M7.

## Evidence

- 2026-09-05 .factory/artifacts/research-agent-memory-2026-09-05.md - Hermes Agent, Claude Code, Codex, Letta and generative-agents memory designs, four options for memory.md, a skill-creation rule
