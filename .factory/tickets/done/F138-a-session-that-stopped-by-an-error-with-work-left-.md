---
id: F138
title: A session that stopped by an error with work left shows on the board
milestone: M27
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user sees in seconds that an agent stopped by an error, and continues it with one click.

## Done when
- [ ] `status --json` has `stalled`: each session that holds work in progress, has no sign of life for 10 minutes, and did not end its turn through the stop check.
- [ ] The stop check records each allowed stop, so a normal stop is never in the list.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
