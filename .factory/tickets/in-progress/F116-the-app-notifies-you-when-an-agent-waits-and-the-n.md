---
id: F116
title: The app notifies you when an agent waits, and the notification opens that session
milestone: M24
blocked-by: []
waiting-on: Can you try the banner one time? Run ./factory ask "Banner test" --needs look --default "none" --context "test" in a project that is not on the screen. Then say if a banner showed and if a click opened that project. - default: The ticket stays open
owner: agent
session:
tried: The app tests pass. A headless test cannot see a macOS banner.
context: The app shows a macOS banner when an agent has no work left without your answer. The tests prove the logic. Nobody saw a real banner on your screen, and nobody proved that a click on it opens the correct project. Only a person at this Mac can see that.
waiting-since: 2026-12-04T12:28:40.293Z
needs: access
yes: I give you one command to run in a project that is not on the screen. You tell me if the banner showed and if a click opened that project
asked-by: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

You see in seconds that an agent waits, and one click takes you to the session that asked, with the context of the work.

## Done when

- [ ] When an agent starts to wait on the user, macOS shows one banner with a sound. A real wait in a test project proves it, with a screenshot.
- [ ] The banner text has 3 parts: the project, what the agent works on in one line, and the question.
- [ ] A click on the banner opens the app on the session that asked. The question and its context are on the screen with no more clicks.
- [ ] No dock badge: the user refused it on 2026-12-02.
- [ ] The app sends no banner for the session that the user looks at, and no second banner for the same wait.
- [ ] A finished agent gets a badge only. A setting turns a banner on for it.
- [ ] Each wait shows its age, for example "waiting 2 min".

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
