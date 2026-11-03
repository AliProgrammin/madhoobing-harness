---
id: F069
title: grill agrees a target, references and a run cap for open goals
milestone: M16
blocked-by: [F062]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

An open goal like "make it feel like Skate" starts only with a target the agent can measure.

## Done when

- [ ] The `grill` skill asks, for an open-ended goal: the score command or the judge rubric, the reference (for example Skate 1, not Skate 3), the tools and access (GPU, Blender), the plateau limit and the run cap, and writes them into the milestone `target:` block.
- [ ] AGENTS.md gets one short section on hill-climb goals, 8 lines or fewer, and the agreement tests pass.
- [ ] A fresh agent with the new grill, given the Skate prompt, writes a milestone with a target block.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Commits

- 4f09ba5 M16 board: hill-climb goals milestone and tickets F064-F069
