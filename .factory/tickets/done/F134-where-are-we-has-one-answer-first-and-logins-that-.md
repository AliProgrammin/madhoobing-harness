---
id: F134
title: Where are we has one answer first, and logins that expired show before the user leaves
milestone: M27
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user reads 3 lines and knows if the goal is finished, where to open the result, and what is left.

## Done when
- [ ] The project rules have `## Where to open it`: one line for each environment with its address.
- [ ] `status` and `report` start with 3 lines: finished or not, where to open it, what is left. `status --json` has the same as `where`.
- [ ] `access check` runs the check command of each login in the access list and marks it ok, expired or unknown. `status --json` has `access`, and the 3 lines name an expired login.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
