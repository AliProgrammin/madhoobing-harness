---
id: F116
title: The app notifies you when an agent waits, and the notification opens that session
milestone: M24
blocked-by: []
waiting-on: How do we prove the banner that shows when an agent waits for you? - default: the ticket stays open
owner: agent
session:
tried: The app tests pass. A headless test cannot see a macOS banner.
context: The app shows a macOS banner when an agent waits for your answer, and a click on it opens that project. The tests prove the logic, but nobody saw a real banner on this Mac.
waiting-since: 2026-12-08T07:47:41.858Z
needs: access
yes:
asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
options: Agent tries first - I drive this Mac with agent-desktop to see and click the banner, and ask you only if that fails | You test it - I give you one command, and you tell me if the banner showed and the click opened the project | Close on the tests - the ticket closes without a real banner check
recommend: Agent tries first - it needs no time from you, and your check stays the fallback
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
