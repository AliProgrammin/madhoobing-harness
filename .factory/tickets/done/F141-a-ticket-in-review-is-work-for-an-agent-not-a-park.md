---
id: F141
title: A ticket in review is work for an agent, not a parking place
milestone: M28
blocked-by: []
waiting-on:
owner: agent
made: 91
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

A ticket that is built reaches done with no word from the user, when an agent can prove it.

## For whom and why

The owner of the projects. In docker-manged-agent the agents stood still for about 130 hours in 14 days, while 15 tickets waited for a live check that an agent can run.

## How to try it

In a test project: move a ticket to in review, run `./factory next`, and read that it gives that ticket for a live proof. Run the stop check, and read that it does not let the agent stop.

## Done when
- [ ] A ticket in review has one field that says what it waits for: a live proof by an agent, a try by the user, or another ticket.
- [ ] `next` gives a ticket that waits for a live proof before new work, the oldest first.
- [ ] The stop check does not let an agent stop while such a ticket is open, unless the agent recorded why it cannot prove it now.
- [ ] The 3 first lines of the status show the count and the age of the oldest one.
- [ ] An old ticket in review with no field gets its value from the agent one time, through one push of `next`.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- b8939c4 F141: plan approved - dream run 2, milestone M28 and its tickets
- eef3abb F141: M28 - a ticket in review is work, one card for an expired login, at most 3 milestones in work, 2 memory shelves, and a plan is shown only on the review page
- 9f2a83e F141: fix round 1 - no login check in the stop hook, a board check that hangs never allows a stop, milestones in work count agent work only, a safe memory archive, duplicate ids refused, and a review that an agent cannot leave
- 84160d6 F141 F144: design change - 2 review states, the memory sort moves exact copies only
- bd741e2 F141 F142: no lock inside a lock, login checks only on request, no hidden hold

## Checks

- 2026-12-05 green: cd madhoob-harness && nice npm test
