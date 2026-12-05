---
id: F151
title: Run the 4-task paired benchmark comparing plain agent and harness
milestone: M29
blocked-by: [F146, F147, F148, F149, F150]
waiting-on:
owner: agent
touches: [madhoob-harness/docs/benchmark-results.md, madhoob-harness/scripts/]
made: 95
---

## Goal

Run the 4-task matched benchmark protocol from `madhoob-harness/docs/harness-measurement.md` comparing plain agent vs. the optimized harness and publish hard numbers on wall time, cost, and escaped defects.

## For whom and why

The harness owner. Without matched empirical trials, overhead versus quality tradeoffs remain guesswork.

## How to try it

Terminal in the repository root:

1. Read `madhoob-harness/docs/benchmark-results.md` to review the 4 matched tasks, environment details, wall times, token/turn counts, and independent evaluator defect counts.
2. Inspect the reproducible benchmark runner script in `madhoob-harness/scripts/` and verify it runs against isolated temp fixtures.

## Done when

- [ ] Reproducible benchmark fixture and runner script exists under `madhoob-harness/scripts/benchmark.mjs` covering 4 task classes: small approved bugfix, medium end-to-end feature, ambiguous UI/UX feature, and high-risk auth/data-boundary change
- [ ] Paired runs execute on isolated temp checkouts with matched model, prompt, and evaluator (alternating order), recording wall time, turns/tokens (when exposed), check counts, and escaped defects
- [ ] `madhoob-harness/docs/benchmark-results.md` publishes all run outcomes (including any failures or timeouts) with concrete recommendations on what to keep or trim

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-12-05 green: node madhoob-harness/scripts/benchmark.mjs --dry-run, node madhoob-harness/scripts/benchmark.mjs --runner codex --timeout 180 --out madhoob-harness/docs/benchmark-results.md

## Commits

- 9473e93 F151: paired 4-task benchmark runner and v96 results report
