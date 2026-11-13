---
id: F092
title: A new decision lists the open tickets that name the same thing
milestone: M21
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

When the user decides "remove X" or "no Y", the agent sees the open tickets that still build X or Y.

## Why

In Forge the user said "i don't want github actions". A CI ticket stayed open, so the agent built CI inside Forge.

## Done when

- [ ] `./factory memory add` prints the open tickets (todo, in-progress, in-review, blocked) whose title or body names the main words of the new decision, with the instruction to cancel or change each before other work. With no match it prints nothing more than today.
- [ ] The match is on whole words, without common stop words, and a test shows a true match and no match for an unrelated ticket.
- [ ] `memory supersede` does the same.
- [ ] The agreement or the `harness-cli` skill says: a decision that removes something cancels the tickets that build it.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 41.

## Commits

- 26de81e B065 F090 F091 F092 F093 board: milestone M21 and its tickets; decision D155
- 2dc8f1d B065 F090 F091 F092 F093 Harness 41: the brief, size, decision matches, board ids in product text
- ad2167d B065 F090 F091 F092 F093 board: in review, with the checks of version 41

## Checks

- 2026-11-13 green: 2026-11-13 green: factory verify run --heavy --label v41 'nice npm test' at the repo root: exit 0, 672/672 pass (receipt .factory/artifacts/verify-v41.json), node madhoob-harness/scripts/release.mjs --check: exit 0
