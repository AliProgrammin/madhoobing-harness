---
id: C047
title: Run the session review on the 4 projects above the memory target
milestone: M24
blocked-by: []
waiting-on: Do you approve the memory clean-up proposals of the 4 large projects: 30 cards in 4 plan files named memory-cleanup-2026-12-03.md? - default: No memory line changes
owner: agent
session:
tried: The 4 pages exist: .factory/plans/memory-cleanup-2026-12-03.md in docker-manged-agent, Agentic-lab, orlan-claude and this repository.
context: The memory of 4 large projects is above its target, so agents can miss an old decision. An agent read each memory and wrote 30 proposals: lines to retire, to merge, or to move to a skill. A merge keeps each fact. No memory line changed. The proposals are on 4 pages, one for each project.
waiting-since: 2026-12-04T12:28:39.876Z
needs: direction
options: Show me the 4 pages - I open them one by one in the review page, and you answer each proposal | Apply only the exact duplicates - I retire lines that repeat another line word for word, and the other proposals stay open | Drop the proposals - no memory line changes, and the 4 projects stay above the target
recommend: Show me the 4 pages
asked-by: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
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
