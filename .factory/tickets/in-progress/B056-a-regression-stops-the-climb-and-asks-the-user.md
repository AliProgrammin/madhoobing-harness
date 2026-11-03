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

- [ ] After a run with a regression, `next` does not return `climb`, the stop hook does not push, and the question names the broken case, with a default.
- [ ] This holds also when the target was already met before the regression.
- [ ] A run with a regression never becomes the new best score.
- [ ] The help text of `target` says this. Proved by tests.

## Notes

Blind verification of M16, line 2: `.factory/artifacts/verify-M16.md`. Today the run exits 1, but `next` still says climb, the hook pushes, and status says nothing waits.

