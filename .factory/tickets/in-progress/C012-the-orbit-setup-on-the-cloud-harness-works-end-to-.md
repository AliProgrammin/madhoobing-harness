---
id: C012
title: The Orbit setup on the cloud Harness works end to end
milestone: M8
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

Your Orbit setup in the cloud Harness works end to end, proved line by line, and what fails is fixed.

## Done when

- [ ] Through the link: sign in, the orbit board, files and artifacts open, the session answers a prompt.
- [ ] On the runner: the v14 stop hook fires in the orbit session, npm run ci is green in the clone, a scratch branch pushes and is deleted, the dev server answers and shows in the Browser tab, the bridge sees an orbit ticket.
- [ ] Every line that fails is fixed in this ticket or named with the reason it cannot be.
- [ ] The runner's Orbit memory Try it yourself names the dev server url, the session, the database and the test command.

## Notes

The user on 2026-09-07: make sure my setup for orbit in the cloud harness is 100 percent working, then I give my colleague access to my setup.

## Commits

- ac5e2e5 board: M8 planned - B018, C012, F039, C011 waiting on the production branch
