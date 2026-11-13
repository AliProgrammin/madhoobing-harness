---
id: F090
title: The brief is a file, and each ticket names the line it serves
milestone: M21
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A project keeps the user's first request as a file. Each ticket names the line of it that the ticket serves. The user sees the tickets outside the brief as one list.

## Why

Forge grew to about 131,000 lines from a 538-word brief: an API, a dashboard, CI. The user said yes to each small step and never saw the total. Plain Claude built about 39,000 lines for the same brief.

## Done when

- [ ] `.factory/brief.md` holds the request in the user's words, as numbered lines (R1, R2, ...). A CLI command creates it from text or a file and prints it. `./factory help` names its path.
- [ ] A ticket can carry `serves:` in its frontmatter: one or more brief lines, or `outside`. `ticket new` accepts `--serves`. An id that is not in the brief is an error with a named reason.
- [ ] One command lists the open tickets that serve no line or say `outside`, with a count. `status` and `report` show the count. `next` says once that the list waits for the user's yes.
- [ ] The command that prints the brief shows coverage: for each line, the count of tickets that serve it and how many of them are done, and "no ticket" on a line that no ticket serves. `./factory report` shows the count of brief lines with no ticket when it is above 0. (Added 2026-11-13 by the user: three brief lines had no ticket for days and nobody saw it.)
- [ ] A project with no `.factory/brief.md` sees none of this: no warning, no changed output. A test proves it.
- [ ] The `grill` skill says when to write the brief and that a ticket outside it goes to the user in one batch. The `harness-cli` skill has the format.
- [ ] Nothing refuses work: the list is a guideline (D016, D134). A test proves each line above.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 41.

## Commits

- 26de81e B065 F090 F091 F092 F093 board: milestone M21 and its tickets; decision D155
- 2dc8f1d B065 F090 F091 F092 F093 Harness 41: the brief, size, decision matches, board ids in product text
- ad2167d B065 F090 F091 F092 F093 board: in review, with the checks of version 41

## Checks

- 2026-11-13 green: 2026-11-13 green: factory verify run --heavy --label v41 'nice npm test' at the repo root: exit 0, 672/672 pass (receipt .factory/artifacts/verify-v41.json), node madhoob-harness/scripts/release.mjs --check: exit 0
