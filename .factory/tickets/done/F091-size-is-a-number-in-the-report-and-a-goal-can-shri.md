---
id: F091
title: Size is a number in the report, and a goal can shrink it
milestone: M21
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The report shows how much the code grew or shrank in the goal. A milestone can have the goal to make the code smaller.

## Why

The harness counts tickets, checks, waits and time. It does not count size, so nobody saw Forge grow.

## Done when

- [ ] `./factory size` prints the tracked line count of the product (not `.factory/`, not `.claude/`, not lock files, not binary files) and the lines added and removed since the goal started. `--number` prints the line count alone, so a milestone target can use it as its score command.
- [ ] `.factory/config` can name one `size:` command of the project. Its output lines `name: number` appear in `./factory size` and in the report. The CLI does not judge them (D012).
- [ ] `./factory report` has one size line: total, added, removed.
- [ ] The `harness-cli` skill has the recipe of a shrink goal: a milestone target with `command: ./factory size --number`, `direction: down` and a threshold, and the rule that the tests stay green.
- [ ] A test proves each line above, in a real git repository made by the test.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 41.

## Commits

- 26de81e B065 F090 F091 F092 F093 board: milestone M21 and its tickets; decision D155
- 2dc8f1d B065 F090 F091 F092 F093 Harness 41: the brief, size, decision matches, board ids in product text
- ad2167d B065 F090 F091 F092 F093 board: in review, with the checks of version 41

## Checks

- 2026-11-13 green: 2026-11-13 green: factory verify run --heavy --label v41 'nice npm test' at the repo root: exit 0, 672/672 pass (receipt .factory/artifacts/verify-v41.json), node madhoob-harness/scripts/release.mjs --check: exit 0
