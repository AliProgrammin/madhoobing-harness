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
- 0f4ef30 board: M8 ships-when, C012 checks and evidence

## Checks

- 2026-09-07 green: runner: npm run ci in /home/ubuntu/projects/orbit - exit 0, 370 tests passed, runner: GET http://127.0.0.1:3000/login - 200 from tmux orbit-preview, runner: scratch harness-ui, preview:navigate then GET /preview/3000/login - 200 with Orbit1 and the sign-in form, Mac: GET https://d2s1isbdxjbrjf.cloudfront.net/login - 200
- 2026-09-07 green: runner: the orbit session answered a prompt and its stop hook ran

## Evidence

- 2026-09-07 .factory/artifacts/C012-orbit-setup.md - every line of the setup check with its command and result
