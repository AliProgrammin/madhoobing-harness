---
id: B057
title: Target waits show in status and the stop hook names them right
milestone: M16
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

The user sees each target that waits for an answer, in status and in the stop hook.

## Done when

- [x] `status` lists a target that waits (plateau, cap, changed, regression) under "waiting on the user", and the count of waits on the user includes it.
- [x] The hook text says "milestone" for a target wait, not "ticket", and does not repeat the id ("M1 - M1 ...").
- [x] `next` separates two waits on two lines. Proved by tests.

## Notes

Blind verification of M16: `.factory/artifacts/verify-M16.md`, other findings.

## Checks

- 2026-11-03 green: nice npm test (610 pass, exit 0), hand retest of the regression journey: next stops, status lists the wait, hook quiet

## Commits

- 0ea569a board: B056 to in-progress, B057 to in-progress, B058 to in-progress
- 517fae1 B057 Target waits show in status and the stop hook names them right
