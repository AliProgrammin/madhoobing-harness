---
id: C047
title: Run the session review on the 4 projects above the memory target
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session:
tried:
context:
waiting-since:
needs:
options:
recommend:
asked-by:
answer: Apply all 30 - I apply them and list each change in my report
answered: 2026-12-09T08:12:34.790Z
---

## Goal

Each project has a memory index in the target of 120 lines.

## Done when

- [ ] The review ran on docker-manged-agent (329 lines), Agentic-lab (153), Madhoobing-harness (123) and orlan-claude (123).
- [ ] The user approved or refused each merge and each retirement, project by project.
- [ ] Each index has 120 lines or fewer, or the ticket says which lines the user kept and why.

## Steps

- [ ] Say what must not change
- [ ] Do it
- [ ] Run the checks that cover it

## Hand-off

- 2026-12-02T17:24:21.431Z: session 90321ef0-95dd-4b0d-a8c7-ed605a430e21 hit its usage limit. The ticket is free for another session.
- Note: The projects column is built, tested and committed. It is not in the installed app yet, because the package check still looks for the old dashboard. An agent repairs that now. ## The projects column - **What is built:** the dashboard screen is gone. The app opens on a project, with the projects colu
- Changed files (git status):
  -  M madhoobing-harness-ui/src/core/agents.ts
  -  M madhoobing-harness-ui/src/core/terminal.ts
  -  M madhoobing-harness-ui/test/editor-agents.test.ts
  - ?? madhoobing-harness-ui/PRODUCT.md
  - ?? madhoobing-harness-ui/scripts/_open.mjs

## Answers

- 2026-12-09 Do I apply the 30 memory clean-up proposals in 4 projects? - Answer: Apply all 30 - I apply them and list each change in my report
