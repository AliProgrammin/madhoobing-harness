---
id: F142
title: One card for a login that expired, with the check at the start of a session and before a stop
milestone: M28
blocked-by: []
waiting-on:
owner: agent
made: 91
---

## Goal

One expired login is one card for the user, and its tickets are free again when the login works.

## For whom and why

The owner of the projects. In docker-manged-agent the agents stood still for about 130 hours in 14 days, while 15 tickets waited for a live check that an agent can run.

## How to try it

In a test project with a login whose check command fails: record 2 tickets that need it, run `./factory questions`, and read one card that names the login, the 2 tickets and the command to run.

## Done when
- [ ] A ticket can wait on a login of the access list. `ticket wait <id> --login "<name>"` records it, with no question of its own.
- [ ] The question page shows one card for each expired login, with the tickets that wait and the command that renews it.
- [ ] `next` and the stop check run the login check when the last result is older than 30 minutes. A login that works again frees its tickets at once.
- [ ] No banner comes at once for that card. It follows the rule of the question page.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
