---
id: B066
title: Outside-the-brief work waits for the user's yes, and v41 fix round
milestone: M21
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

Work outside the brief waits for the user's yes, and the defects that the independent check of version 41 found are fixed, as harness version 42.

## Why

The independent check of version 41 found that `next` handed out a ticket with `serves: outside` as normal work ("implement F005"), `alsoReady` offered it to new agents, and the stop hook pushed "Build it" for it. That is the failure that milestone M21 exists to stop.

## Done when

- [ ] In a project with a brief, `next` gives the tickets that serve a brief line first. Outside tickets come last and never appear in `alsoReady`. A test proves it.
- [ ] When only outside work is left, `next` returns `ask`, not `implement`. It says the ticket is outside the brief and needs the user's yes, and gives `./factory ticket wait <id> "<question> - default: ..."` and, after the yes, `./factory brief add` and `./factory ticket serves`. A test proves it.
- [ ] `./factory brief add "<text>"` appends the next R line and prints its id. `./factory ticket serves <id> <R..|outside>` sets `serves` on a ticket that exists, and refuses a line that is not in the brief. Tests prove both.
- [ ] The `grill` and `harness-cli` skills say that the user's yes makes the brief grow, and that `outside` always means not yet agreed.
- [ ] The stop hook does not push "Build it" for an outside ticket. Its push names the ask. A test proves it. A project with no brief gets byte-identical stop hook output to version 41, proved by a test.
- [ ] Each session hears once about the outside list, not only the first session. A test proves it.
- [ ] In `mode: cloud`, `next` gives the `ticket wait` path. A test proves it.
- [ ] A `size:` command that hangs stops after 30 s, and `size` and `report` print one line that says it passed its limit. A `size:` command that exits non-zero shows its exit code and the first line of its stderr in `size`. The report says "size command failed (exit N)" and shows none of its numbers. Tests prove both.
- [ ] `verify ids` reports ticket and decision ids only, not milestone ids. A `product-text:` path that does not exist, or that leaves the project root, prints one line that names it and is not read. A test proves it.
- [ ] The line under the `memory add` and `supersede` matches fits a "keep" decision: check each ticket against the decision, cancel or change the ones that it removes. The match finds the singular or the plural form of a main word, on whole words. A test proves it.
- [ ] `brief outside` prints a removed line in upper case and says it is not in the brief. `./factory brief` prints one warning line for a duplicate id. The `.factory/config` template and the `harness-cli` skill name the `size:` and `product-text:` keys. Tests prove each.
- [ ] Where the size limit allows, the agreement says "subagent brief" where "brief" could also mean the project brief. The agreement stays under its size limits.
- [ ] Every v41 command and file format still works. The full suite passes and `release.mjs --check` exits 0, as harness version 42.

## Checks

- 2026-11-13 green: 2026-11-13 green: factory verify run --heavy --label v42 'nice npm test' at the repo root: exit 0, 685/685 pass (receipt .factory/artifacts/verify-v42.json), node madhoob-harness/scripts/release.mjs --check: exit 0

## Commits

- 28ad085 B066 Harness 42: work outside the brief waits for the user's yes
- 16d43c7 B066 board: in review, with the checks of version 42
- 0e406e9 B066 board: version 42 is in the 9 projects; M21 harness tickets done
