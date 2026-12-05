---
id: C047
title: Run the session review on the 4 projects above the memory target
milestone: M24
blocked-by: []
waiting-on: Do I apply the 30 memory clean-up proposals in 4 projects? - default: no memory line changes
owner: agent
session:
tried: The 4 proposal pages exist: .factory/plans/memory-cleanup-2026-12-03.md in docker-manged-agent, Agentic-lab, orlan-claude and this repository.
context: The memory files of 4 large projects are above their size target, so agents can miss an old decision. I wrote 30 proposals: retire a line, merge two lines, or move a line to a skill. A merge keeps each fact.
waiting-since: 2026-12-08T07:47:41.215Z
needs: direction
options: Apply all 30 - I apply them and list each change in my report | Show me first - I open the 4 proposal pages for your review | Leave the memory - no line changes
recommend: Apply all 30 - each change is a git commit, so you can undo any single line later
asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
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
