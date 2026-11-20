---
id: B080
title: Fix Harness UI watcher polling and the two known red checks (web-check, handy-check)
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoobing-harness-ui/src/core/watch.ts, madhoobing-harness-ui/src/, madhoobing-harness-ui/scripts/]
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

- 2026-11-20 green: vitest 37/37 files (227/227 tests), web-check.mjs 89/89, handy-check.mjs 21/21

## Commits

- 7d6421a B080 Stop polling done/cancelled tickets in watch.ts and fix web-check and handy-check
