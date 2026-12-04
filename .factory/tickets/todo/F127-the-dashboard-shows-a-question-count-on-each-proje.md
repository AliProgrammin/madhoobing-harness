---
id: F127
title: The dashboard shows a question count on each project in place of the Needs you list, and one banner comes when the page is ready
milestone: M25
blocked-by: [F126]
waiting-on:
owner: agent
---

## Goal

The user sees a small count on a project, opens its question page with one click, and gets one banner when an agent has no more work without an answer.

## Done when

- [ ] The Needs you list is not on the dashboard.
- [ ] A project card shows the count of open questions. A click opens the question page of that project in the Review tab.
- [ ] One banner comes when the question page of a project becomes ready, with the topics. No banner comes for a single recorded question.
- [ ] The banner of an agent that waits in its terminal, and the banner of a plan review, stay.
- [ ] The app tests pass, and a screenshot of the dashboard with a count is in the ticket evidence.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
