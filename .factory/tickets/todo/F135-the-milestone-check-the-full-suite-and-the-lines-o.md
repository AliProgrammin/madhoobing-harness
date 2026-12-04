---
id: F135
title: The milestone check: the full suite and the lines of the brief, in one command
milestone: M27
blocked-by: []
waiting-on:
owner: agent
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
