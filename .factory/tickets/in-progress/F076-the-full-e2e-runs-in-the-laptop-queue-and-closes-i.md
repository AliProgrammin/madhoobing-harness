---
id: F076
title: The full e2e runs in the laptop queue and closes its stack
milestone: M17
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

A heavy check runs on dev or staging when it can, else in the laptop queue across all projects, and the full e2e closes its stack after the run (D143).

## Done when

- [x] The agreement says: dev or staging first, then `verify run --heavy` on this machine, which waits its turn with every project; start it in the background with a timeout and run light checks meanwhile; the full e2e starts, runs and stops its stack in one heavy command - asserted in agreement.test.mjs.
- [x] `browser-qa` and the `project.md` scaffold say the same, and `project.md` has a line for where each heavy check runs and for the one heavy e2e command.
- [x] Harness version 30; `nice npm test` exits 0.

## Notes

