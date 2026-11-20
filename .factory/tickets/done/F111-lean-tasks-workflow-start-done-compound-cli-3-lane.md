---
id: F111
title: Lean Tasks workflow: start/done compound CLI, 3-lane default, conflict-free memory, auto-cleanup
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/bin/factory.mjs, madhoob-harness/test/]
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-11-20 green: vnext-f110-f111.test.mjs 10/10, cli-safety 42/42, release check ok

## Commits

- 764d8f8 F110 F111 Harness v57: auto What Changed feed (.factory/changes), Stop hook enforcement, Lean Tasks, conflict-free memory, auto-cleanup
