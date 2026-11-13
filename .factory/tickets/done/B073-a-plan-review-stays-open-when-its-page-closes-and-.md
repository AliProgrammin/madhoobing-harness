---
id: B073
title: A plan review stays open when its page closes, and records that it waits
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.claude/skills/plan-review, madhoob-harness/test]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A plan review that the user did not answer stays open at its address, and the project records that a review waits.

## Done when

- [ ] When Plannotator ends a review as `dismissed`, `review.mjs` starts it again on the same port and does not exit, proved by a test
- [ ] While a review is open, `.factory/state/review.json` holds its url, title, pages and pid; the file is gone after the review ends, proved by a test
- [ ] With the real Plannotator on this machine: a page opens, closes, and after 40 seconds the same address answers again
- [ ] The `plan-review` skill names the `dismissed` result and tells the agent to give the address and the file path of each page

## Notes

Cause, seen in igrafx-trial on 2026-11-13: with `--gate --json`, Plannotator 0.28.61 holds a client lease. When the last tab with the page goes away for 30 seconds, it ends the review as `dismissed`. The app has one browser pane for all projects, so a page of another project replaces the review page.

## Evidence

- 2026-11-13 .factory/artifacts/B073-real-plannotator.log - the real Plannotator: page closed, review open again, approval received (local only)

## Checks

- 2026-11-13 green: nice node --test test/plan-review.test.mjs test/review-fixes.test.mjs (in madhoob-harness, 34 of 34), nice npm test (in madhoob-harness, 703 of 703), node madhoob-harness/scripts/release.mjs --check

## Commits

- 9cca837 B073 Harness version 49: a plan review stays open when its page closes
