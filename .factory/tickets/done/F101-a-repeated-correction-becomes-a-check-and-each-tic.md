---
id: F101
title: A repeated correction becomes a check, and each ticket kind has its short step list
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A mistake that the user corrects twice gets a check. A ticket carries the short steps of its kind.

## Why

From pstack `/correct` and its playbooks: ideas only. The audit showed that text rules are often ignored and that rules with a mechanism work. Record keeping was 30% of agent actions.

## Done when

- [x] The `.factory/project.md` template has a section `## Rules and their checks`: a table of rule, the check that enforces it (a test, a lint rule, a script in the project's checks), and the date. `update` changes no existing project.md.
- [x] The `harness-cli` skill says: when the user corrects the same mistake a second time, add a check that fails on that mistake, prove that it fails on the old state, add the row, and remove the text rule if the check covers it.
- [x] `ticket new` scaffolds a short `## Steps` list by type. Bug: reproduce it as a user, find the cause, the smallest fix, a test that failed first, use it as a user, revert what a wrong guess added. Feature: the smallest slice that runs, build, check as a user, add the feature map entry, remove what the change orphaned. Chore: say what must not change, do it, run the checks that cover it. A skipped step stays with `skip: <reason>`.
- [x] The ticket format in `FORMATS.md` names the section. A ticket with no `## Steps` section works as before. The tests prove the three scaffolds.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- 897dfad C038 F100 F101 F102 F103 Harness version 45: a smaller harness, the recipe and feature map, steps by kind, the new-user pass, session grading

## Notes

Released in harness version 45 (commit 897dfad).

- project.md template: `## Rules and their checks` with a `| Rule | Check | Date |` table.
  update writes project.md only when it is missing.
- harness-cli: "A repeated correction becomes a check".
- ticket new writes `## Steps` after the "Done when" list: bug 6 steps, feature 5, chore 3.
  FORMATS.md names the section and the `skip: <reason>` form. No command reads the ticks.
- Tests: test/lean.test.mjs F101 group (3 tests); sessions.test.mjs now expects the Steps.

## Checks

- 2026-11-13 green: nice npm test (in madhoob-harness, 721 of 721), node madhoob-harness/scripts/release.mjs --check
