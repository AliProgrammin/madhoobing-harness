---
id: F136
title: A mode for a known scope: one plan, no stop between scopes, a budget for each scope
milestone: M27
blocked-by: [F135]
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

A goal with a full written brief builds fast, with no stop for approval between its scopes.

## Done when
- [ ] The user selects the mode at the end of grilling. `goal mode known|steps` records it, and `status --json` shows it.
- [ ] In the known mode a ticket of normal risk needs its green checks only. The review comes one time, in the milestone check.
- [ ] A milestone has a time budget. When the work passes it, `next` tells the agent to record the rest and move to the next scope.
- [ ] The milestone check asks one time: what code can we delete. The answer is recorded.
- [ ] A question for the user and a step on a live system work as in the normal mode.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
