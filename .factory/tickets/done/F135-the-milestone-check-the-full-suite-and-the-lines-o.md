---
id: F135
title: The milestone check: the full suite and the lines of the brief, in one command
milestone: M27
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

A milestone cannot close with a red suite or with a line of the brief that has no done ticket and no proof.

## Done when
- [ ] `milestone check <id>` runs the test command of the project rules, and lists each line of the brief that the milestone serves with no done ticket or no proof.
- [ ] The milestone cannot close while the check fails. A red test can stay only on the list of known red checks.
- [ ] A run that hits its time limit says timed out, not failed.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
- 8ebe504 F132 F135: the ticket check that is off shows in the move, the changes log, the report and status; the milestone check holds only milestones of this version
