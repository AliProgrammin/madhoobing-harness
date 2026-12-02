---
id: F118
title: The new home of the app: what waits on you is first
milestone: M24
blocked-by: [F117]
waiting-on:
owner: agent
session:
---

## Goal

The first screen of the app is the list of what waits on the user, across all projects, in the layout that the user selected.

## Done when

- [ ] The home lists each wait of each project, the oldest first, then ready for review, then working agents with one line each. Done work is folded.
- [ ] A real form submit in the built app proves it: an agent waits, the card shows, the user answers, the card leaves. A screenshot is in the ticket evidence.
- [ ] The view of one project is one click away.
- [ ] The app tests and the type check give exit code 0.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Hand-off

- 2026-12-02T17:24:21.431Z: session 90321ef0-95dd-4b0d-a8c7-ed605a430e21 hit its usage limit. The ticket is free for another session.
- Note: The projects column is built, tested and committed. It is not in the installed app yet, because the package check still looks for the old dashboard. An agent repairs that now. ## The projects column - **What is built:** the dashboard screen is gone. The app opens on a project, with the projects colu
- Changed files (git status):
  -  M madhoobing-harness-ui/src/core/agents.ts
  -  M madhoobing-harness-ui/src/core/terminal.ts
  -  M madhoobing-harness-ui/test/editor-agents.test.ts
  - ?? madhoobing-harness-ui/PRODUCT.md
  - ?? madhoobing-harness-ui/scripts/_open.mjs
