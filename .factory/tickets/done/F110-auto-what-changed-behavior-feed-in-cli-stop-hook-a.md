---
id: F110
title: Auto What Changed behavior feed in CLI, Stop hook, and Harness App
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/bin/factory.mjs, madhoob-harness/templates/basic/.factory/hooks/engine.mjs, madhoobing-harness-ui/src/]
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

- 2026-11-20 green: vnext-f110-f111.test.mjs 10/10, vitest 234/234, web-check 89/89

## Commits

- 764d8f8 F110 F111 Harness v57: auto What Changed feed (.factory/changes), Stop hook enforcement, Lean Tasks, conflict-free memory, auto-cleanup
- 711f161 F113 F110 Per-project Browser state (PreviewManager) and live Changes panel in Harness App
