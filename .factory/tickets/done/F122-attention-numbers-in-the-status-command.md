---
id: F122
title: Attention numbers in the status command
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user sees how long agents waited and how many questions were necessary.

## Done when

- [ ] `factory status` shows, for the last 7 days: the minutes that agents were blocked on the user, the median time to an answer, the number of questions, and the share answered with the default.
- [ ] It lists the question topics where the user took the default 3 times in sequence.
- [ ] `--json` returns the same numbers.
- [ ] The numbers are work facts read from the question records. No hour estimate comes back.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-12-02 green: cd madhoob-harness && nice npm test (exit 0, verify-v74)

## Commits

- ee1b458 F122: status shows the attention numbers of the last 7 days
