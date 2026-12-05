---
id: F150
title: Refactor CLI source modules into clean domain folders and remove dead legacy branches
milestone: M29
blocked-by: [F147, F148, F149]
waiting-on:
owner: agent
touches: [madhoob-harness/src/, madhoob-harness/scripts/build-cli.mjs]
made: 95
---

## Goal

Reorganize `madhoob-harness/src/` (especially the 8 layered `09` files) into clear domain modules and prune dead legacy branches without changing CLI behavior.

## For whom and why

Harness maintainers. The 16,146-line CLI split across `09` through `09h` makes guard and board changes hard to trace and prone to regressions.

## How to try it

Terminal in the repository root:

1. Inspect `madhoob-harness/src/` and `madhoob-harness/scripts/build-cli.mjs` to see clean domain-named modules with every file under the 1,500-line limit.
2. Run `node madhoob-harness/scripts/build-cli.mjs --check` and confirm deterministic compilation into `madhoob-harness/bin/factory.mjs`.
3. Run `cd madhoob-harness && nice npm test` and `nice npm run test:guards` and confirm zero regressions.

## Done when

- [ ] `madhoob-harness/src/` is organized into clear domain modules (core/constants, skills, board/tickets, update/init, milestones/reports, memory/targets, next/status, questions/people, review/session, cli-dispatch) with no `09b`..`09h` patch-stack naming and every module under 1,500 lines
- [ ] Dead/unreachable legacy code paths identified during audit are removed
- [ ] `node madhoob-harness/scripts/build-cli.mjs --check`, `npm run test:guards`, and `npm test` all pass with exit code 0

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-12-05 green: node madhoob-harness/scripts/build-cli.mjs --check, cd madhoob-harness && nice npm run test:guards

## Commits

- 49e5110 F150: refactor CLI sources into 16 domain modules and prune redundant review argument
