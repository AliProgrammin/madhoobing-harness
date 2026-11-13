---
id: F102
title: The checker follows click paths, a new user tries the product at a milestone end, and the plan looks for an existing tool first
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: harness45
---

## Goal

The check of a feature finds what a quick look misses, and the product gets one look from outside at each milestone end.

## Why

Ideas from ECC (`click-path-audit`, `search-first`, MIT license) and from the Forge and Madhoob comparison of 13 Nov: 10 improvements for Forge were found only when another product was put next to it.

## Done when

- [ ] The `browser-qa` skill has a short click-path method: follow each button of the changed surface through each state it can reach (first use, second use, undo, error, reload), not only 'the page loads'.
- [ ] The `verify` skill has the new-user pass: at a milestone end one agent gets only the product and its README, installs it, uses it, and lists what is hard. It also says: where another model family is installed (Codex), run the milestone-end check there.
- [ ] When a milestone is complete, `next` proposes the new-user pass one time, beside the clean-up ticket. It creates nothing.
- [ ] The `grill` skill says in at most 3 lines: look for an existing tool, library or part of the code base before you plan a new one.
- [ ] An optional skill `database-migrations` ships off by default, written in our own words: changes with no downtime, expand then contract, backfill in batches, a rollback for each step. `skills list` shows it as optional.
- [ ] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
