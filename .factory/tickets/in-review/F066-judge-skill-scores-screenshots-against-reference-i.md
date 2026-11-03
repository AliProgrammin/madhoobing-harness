---
id: F066
title: judge skill scores screenshots against reference images
milestone: M16
blocked-by: [F062]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

A goal with no plain test, like how a game looks, gets a score from a panel of fresh judges.

## Done when

- [ ] Optional skill `judge` in the template: the user puts reference images in `.factory/references/`, the agent captures the same states from the build, a panel of fresh subagents scores each pair against a written rubric, and the skill prints the median as the score line that F064 reads.
- [ ] Each judge brief holds the rubric and the images only, never the plan. A test checks this.
- [ ] The panel uses subagents of the current runtime, plus Codex when it is installed (D137).
- [ ] On a fixture with 3 reference images and 3 captures, the skill prints one valid score line with 3 cases.

## Notes

Plan: `.factory/plans/hill-climb-goals.html`. Defaults: D137.

## Checks

- 2026-11-03 green: nice npm test (593 pass, 0 fail, exit 0)
- 2026-11-03 green: nice node --test madhoob-harness/test/judge.test.mjs (4 pass); real 4-judge panel on a fixture

## Commits

- d7ce43f board: F064 to in-progress, F065 to in-progress, F066 to in-progress
- 7e93e25 F066 Add the judge skill: a panel of fresh judges scores captures against reference images
- 293f2b6 F066 judge names no model and uses specific drift keywords

## Evidence

- 2026-11-03 .factory/artifacts/judge-F066-fixture.md
