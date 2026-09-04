---
id: F023
title: End to end: the user opens the link, sets the password and watches a TODO ticket
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: high
blocked-by: [F022]
---

## Goal

The user's path works end to end, proved blind: open the link, set the password, see the TODO
project, watch the session, and see a new Orbit ticket arrive in it.

## Done when

- [ ] A blind verifier with only the milestone's "Ships when" list opens the link in Playwright
      at 390x844 and at 1440x900, completes setup with a token read on the VM by the
      orchestrator's script (never printed), signs in, and sees the TODO board, a file, an
      artifact and the terminal.
- [ ] A ticket filed in Orbit's TODO project appears as a typed brief in that terminal within
      two minutes, and the bridge's comment appears in Orbit.
- [ ] Screenshots of each step are attached as evidence to this ticket.
- [ ] The Mac app's `npm run check` is green on the same commit.

## Commits

- fd99788 board: M5 - the Harness app in the browser, served from the VM (F018-F023)
