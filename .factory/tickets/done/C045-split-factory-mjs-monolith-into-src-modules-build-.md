---
id: C045
title: Split factory.mjs monolith into src/ modules, build-time bundle, and fast in-process tests
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/src/, madhoob-harness/bin/factory.mjs, madhoob-harness/scripts/]
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Say what must not change
- [ ] Do it
- [ ] Run the checks that cover it

## Checks

- 2026-11-20 green: build-cli --check ok, release --check ok, madhoob-harness npm test 731/731 (48.8s), vitest 240/240

## Commits

- a555dd8 C045 Split factory.mjs into 11 src modules, untrack duplicate app bundle, and cut test runtime from 125s to 49s
