---
id: F116
title: The app notifies you when an agent waits, and the notification opens that session
milestone: M24
blocked-by: []
waiting-on:
owner: agent
---

## Goal

You see in seconds that an agent waits, and one click takes you to the session that asked, with the context of the work.

## Done when

- [ ] When an agent starts to wait on the user, macOS shows one banner with a sound. A real wait in a test project proves it, with a screenshot.
- [ ] The banner text has 3 parts: the project, what the agent works on in one line, and the question.
- [ ] A click on the banner opens the app on the session that asked. The question and its context are on the screen with no more clicks.
- [ ] The dock icon shows the number of agents that wait. It goes to 0 when each wait has an answer.
- [ ] The app sends no banner for the session that the user looks at, and no second banner for the same wait.
- [ ] A finished agent gets a badge only. A setting turns a banner on for it.
- [ ] Each wait shows its age, for example "waiting 2 min".

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
