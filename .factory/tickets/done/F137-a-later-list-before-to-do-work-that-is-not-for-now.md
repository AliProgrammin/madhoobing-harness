---
id: F137
title: A Later list before To do: work that is not for now, and a check that old work is still wanted
milestone: M27
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The board shows only the work of now, and old work is asked about one time, as one group.

## Done when
- [ ] `ticket later <id> "<why>"` moves a ticket out of the work of now, and `ticket now <id>` brings it back. `next` never gives a ticket that is in Later. A parked ticket shows in the same list.
- [ ] `status --json` has `later` with the reason and the date of each item.
- [ ] The dream skill lists each Later item that is older than 30 days as one group card: keep, or cancel.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
