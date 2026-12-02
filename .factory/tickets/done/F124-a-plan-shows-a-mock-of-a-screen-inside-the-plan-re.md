---
id: F124
title: A plan shows a mock of a screen inside the plan review page
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user reviews a mock in the same page as the plan, so there is one place to review.

## Done when

- [ ] A plan file can name a local HTML mock, and the plan review page shows it inside the plan, at a size that a person can judge.
- [ ] The user can write a note on the mock, and the note comes back to the agent with the other answers.
- [ ] A mock that is not in the project folder is refused.
- [ ] The grilling skill and the impeccable step of the agreement tell the agent to put each mock in the plan.
- [ ] A real plan with 3 mocks is in the ticket evidence.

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

## Checks

- 2026-12-02 green: a test plan with a mock through ./factory review: screenshot shows the live mock (exit 0), cd madhoob-harness && nice npm test (exit 0, verify-v78)

## Evidence

- 2026-12-02 .factory/artifacts/F124/harness-layout-plan.png - 2 live mocks inside a plan in the harness folder layout (local only)
