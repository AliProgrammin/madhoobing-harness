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

## Checks

- 2026-11-08 green: nice npm test (root) exit 0, 618/618; app vitest 173/173; v30 in orlan-claude 5a6cd8f and Agentic-lab 6704d836

## Commits

- 79bac45 F076 Heavy checks run on dev or staging first, else in the laptop queue, and the full e2e closes its stack
- e79bd1f F076 The app bundle carries harness version 30
