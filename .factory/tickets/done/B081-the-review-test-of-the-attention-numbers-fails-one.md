---
id: B081
title: The review test of the attention numbers fails one time in some runs: the closed event is read before it is written
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Reproduce it as a user, end to end
- [ ] Find the cause
- [ ] Make the smallest fix
- [ ] Add a test that failed before the fix
- [ ] Use it as a user again
- [ ] Revert what a wrong guess added

## Checks

- 2026-12-02 green: 60 repeat runs of test/plan-review.test.mjs under load: 4 failed before, 0 after, cd madhoob-harness && nice npm test (exit 0, verify-v76)

## Commits

- 6ae91a5 B081: a review catches a stop that comes right after it prints its address
