---
id: F131
title: The dashboard shows parked tickets, and a click opens one again
milestone: M26
blocked-by: [F128]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user sees how many tickets are parked for a project and can open one again without a terminal.

## Done when
- [ ] A project card shows the count of parked tickets when it is above zero.
- [ ] A click lists the parked tickets with their question and, if there is one, the blocker. One button opens a ticket again.
- [ ] The app tests pass, and a screenshot is in the ticket evidence.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- a245da6 F130 F131: one question page with the waiting plan first, one chip for each project, and parked tickets on the dashboard
