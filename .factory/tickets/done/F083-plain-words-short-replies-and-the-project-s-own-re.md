---
id: F083
title: Plain words, short replies and the project's own README
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The user reads short replies in plain words, and a project keeps a real README.

## Done when

- [ ] The `simple-english` lint has two new checks: a reply over a length budget with no answer in its first lines, and a new name (an invented product or code name, a ticket id) used with no explanation. Each has tests.
- [ ] The agreement says: the answer first; explain each new name once; no ticket ids in text for the user unless the user used them; search before you ask the user for a fact. The two report rules become one.
- [ ] `factory init` and `update` never put the harness README in the place of a project's README. A project with no README gets none from the harness. At a first milestone end, `next` reminds the agent to write a product README when the project has none. Proved by tests.
- [ ] The CLI help and shipped text carry no decision ids of this repo (for example "(D108)" in `help goal`).

## Notes

- Evidence: corrections-study.md (20 corrections on long or unclear replies), session-22b77fdb.md ("what is forge" 3 times), compare-product.md (the root README of the harness project is the harness template).

## Commits

- 1c2acfa F080 F081 F082 F083 board: milestone M19, batch A tickets
- 7fd077b F080 F081 F082 F083 Harness version 34: guidelines with a mechanism behind each one
- f7b746e F080 F081 F082 F083 Record the verification receipts of harness version 34

## Checks

- 2026-11-12 green: my test in a temp project: the mechanism prints its hint or warning and the command still works, ./factory verify run --heavy nice npm test exit 0, 614 tests (agent run); app vitest exit 0, 181, node madhoob-harness/scripts/release.mjs --check exit 0 at version 34 (my run)
