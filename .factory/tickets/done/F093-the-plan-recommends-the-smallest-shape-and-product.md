---
id: F093
title: The plan recommends the smallest shape, and product text has no ticket ids
milestone: M21
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The agent recommends the smallest design that meets the brief. Product text carries no ticket ids.

## Why

On the first evening the harness agent recommended "EKS run" and the plain agent "laptop agent" for the same answer. Forge help text has lines with F017, F019, F020.

## Done when

- [ ] The `grill` skill says: recommend the smallest option. Recommend a larger one only when a named line of the brief needs it, and name that line.
- [ ] A CLI check finds ids of this project's own board (tickets, milestones, decisions) in product text. By default it reads `README*` and `docs/`. `.factory/config` can add paths with `product-text:`. It prints file, line and id, and exits 0 with nothing found.
- [ ] `./factory report` shows the count when it is above 0. A move of a ticket to done is never refused for it.
- [ ] An id that is not on the board (for example `F16` as a key name) is not reported. A test proves it.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 41.

## Commits

- 26de81e B065 F090 F091 F092 F093 board: milestone M21 and its tickets; decision D155
- 2dc8f1d B065 F090 F091 F092 F093 Harness 41: the brief, size, decision matches, board ids in product text
- ad2167d B065 F090 F091 F092 F093 board: in review, with the checks of version 41

## Checks

- 2026-11-13 green: 2026-11-13 green: factory verify run --heavy --label v41 'nice npm test' at the repo root: exit 0, 672/672 pass (receipt .factory/artifacts/verify-v41.json), node madhoob-harness/scripts/release.mjs --check: exit 0
