---
id: F102
title: The checker follows click paths, a new user tries the product at a milestone end, and the plan looks for an existing tool first
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The check of a feature finds what a quick look misses, and the product gets one look from outside at each milestone end.

## Why

Ideas from ECC (`click-path-audit`, `search-first`, MIT license) and from the Forge and Madhoob comparison of 13 Nov: 10 improvements for Forge were found only when another product was put next to it.

## Done when

- [x] The `browser-qa` skill has a short click-path method: follow each button of the changed surface through each state it can reach (first use, second use, undo, error, reload), not only 'the page loads'.
- [x] The `verify` skill has the new-user pass: at a milestone end one agent gets only the product and its README, installs it, uses it, and lists what is hard. It also says: where another model family is installed (Codex), run the milestone-end check there.
- [x] When a milestone is complete, `next` proposes the new-user pass one time, beside the clean-up ticket. It creates nothing.
- [x] The `grill` skill says in at most 3 lines: look for an existing tool, library or part of the code base before you plan a new one.
- [x] An optional skill `database-migrations` ships off by default, written in our own words: changes with no downtime, expand then contract, backfill in batches, a rollback for each step. `skills list` shows it as optional.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- 897dfad C038 F100 F101 F102 F103 Harness version 45: a smaller harness, the recipe and feature map, steps by kind, the new-user pass, session grading
- e204db3 F100 F102 Harness version 45: the new files of the app bundle

## Notes

Released in harness version 45 (commit 897dfad, bundle e204db3).

- browser-qa: the click-path paragraph (first use, second use, undo, error, reload).
- verify: "The new-user pass, at a milestone end", and the Codex check where `codex` is on the
  PATH.
- next: when a milestone becomes complete, a plain next carries `newUserPass` one time, with or
  without waste. It creates nothing.
- grill: 3 lines on looking for an existing tool, library or code first. The marketing grill has
  the same rule for assets.
- database-migrations: optional, off by default, own words (expand then contract, short
  migrations, batch backfill, rollback of each step).
- Tests: clean.test.mjs F102 (failed before the code), lean.test.mjs F102 group (2 tests, written
  after the text).

## Checks

- 2026-11-13 green: nice npm test (in madhoob-harness, 721 of 721), node madhoob-harness/scripts/release.mjs --check
