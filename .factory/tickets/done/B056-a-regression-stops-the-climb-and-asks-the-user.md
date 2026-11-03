---
id: B056
title: A regression stops the climb and asks the user
milestone: M16
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

A case that passed before and fails now stops the climb, and the user decides what comes next.

## Done when

- [x] After a run with a regression, `next` does not return `climb`, the stop hook does not push, and the question names the broken case, with a default.
- [x] This holds also when the target was already met before the regression.
- [x] A run with a regression never becomes the new best score.
- [x] The help text of `target` says this. Proved by tests.

## Notes

Blind verification of M16, line 2: `.factory/artifacts/verify-M16.md`. Today the run exits 1, but `next` still says climb, the hook pushes, and status says nothing waits.

## Checks

- 2026-11-03 green: nice npm test (610 pass, exit 0), hand retest of the regression journey: next stops, status lists the wait, hook quiet

## Commits

- 0ea569a board: B056 to in-progress, B057 to in-progress, B058 to in-progress
- b255426 B056 A regression stops the climb and asks the user
- 85e2cde B056 The agreement says a regression stops the climb
