---
id: F120
title: After 30 minutes with no answer, the agent takes its default for a choice that it can undo
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session:
---

## Goal

An agent does not lose more than 30 minutes on a choice that it can undo, and the user sees each such decision.

## Done when

- [ ] A question carries a mark: the agent can undo this choice, or not. Without the mark, the question waits with no limit.
- [ ] After 30 minutes with no answer, the CLI records the default as the answer, with the time and the words "decided without you".
- [ ] A choice that touches production, deletes data, spends money or bends a stated limit never gets the mark. A test proves the refusal.
- [ ] The app shows a "decided without you" list with each such decision and what to do to reverse it.
- [ ] The 30 minutes are a setting in `.factory/config`.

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
