---
id: F143
title: A board that shows what matters: at most 3 milestones in work, and each ticket names its line of the brief
milestone: M28
blocked-by: []
waiting-on:
owner: agent
made: 91
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user sees which milestone is in work, and no ticket hides behind a line of the brief that fits everything.

## For whom and why

The owner of the projects. In docker-manged-agent the agents stood still for about 130 hours in 14 days, while 15 tickets waited for a live check that an agent can run.

## How to try it

In a test project with a brief: make a ticket with no line of the brief, and read the refusal. Start work in 4 milestones, and read that `next` gives only work of the 3 oldest.

## Done when
- [ ] At most 3 milestones are in work. `next` gives work of the oldest milestones in work first. The number is in the project config.
- [ ] A bug that the agent marks as one that breaks live use is free of the limit.
- [ ] In a project with a brief, a new ticket names its line or says outside with a reason. With neither, the command refuses.
- [ ] A line of the brief that fits each ticket gets a warning when it is written.
- [ ] The 3 first lines name each line of the brief that has no ticket.
- [ ] A project with more than 3 milestones in work today is not blocked: the limit applies to the start of a new milestone.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- eef3abb F141: M28 - a ticket in review is work, one card for an expired login, at most 3 milestones in work, 2 memory shelves, and a plan is shown only on the review page

## Checks

- 2026-12-05 green: cd madhoob-harness && nice npm test
