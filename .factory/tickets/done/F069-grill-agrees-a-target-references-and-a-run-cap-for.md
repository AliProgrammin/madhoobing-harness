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

- [x] The `grill` skill asks, for an open-ended goal: the score command or the judge rubric, the reference (for example Skate 1, not Skate 3), the tools and access (GPU, Blender), the plateau limit and the run cap, and writes them into the milestone `target:` block.
- [x] AGENTS.md gets one short section on hill-climb goals, 8 lines or fewer, and the agreement tests pass.
- [x] A fresh agent with the new grill, given the Skate prompt, writes a milestone with a target block.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Commits

- 4f09ba5 M16 board: hill-climb goals milestone and tickets F064-F069
- 5819a29 F069 grill agrees a target for an open goal
- 89276e3 board: F067 to in-progress, F068 to in-progress, F069 to in-progress
- 14b1a18 F069 grill names the command that turns on the judge skill
- 8196203 board: F069 to in-review

## Checks

- 2026-11-03 green: nice npm test (593 pass) before the last grill line; agreement tests pass after it, fresh agent with the Skate prompt wrote 2 milestones with target blocks; target show read both
