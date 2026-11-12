---
id: F080
title: A new project has a working result on its first day
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The first work of a new project is the smallest version that runs end to end, and the agent runs it. The project grows from there.

## Done when

- [ ] The agreement and the `grill` skill say: the first ticket of a new goal with nothing runnable is the smallest end-to-end slice (one path a user can run), before any platform, pipeline or second service. The reason is in the text.
- [ ] A mechanism backs it: a milestone file has a line "Runs end to end: <command or url>" in its scaffold, and `./factory next` on a milestone with no done ticket and an empty line says so in its hint. Proved by a test.
- [ ] The agreement byte cap test and the lint pass.

## Notes

- Evidence: compare-process.md. First working app after 15 h with the harness, 2 h with plain Claude, from the same brief.

## Commits

- 1c2acfa F080 F081 F082 F083 board: milestone M19, batch A tickets
- 5a4d0eb board: F080 to in-progress, F081 to in-progress, F082 to in-progress
- 7fd077b F080 F081 F082 F083 Harness version 34: guidelines with a mechanism behind each one
- f7b746e F080 F081 F082 F083 Record the verification receipts of harness version 34

## Checks

- 2026-11-12 green: my test in a temp project: the mechanism prints its hint or warning and the command still works, ./factory verify run --heavy nice npm test exit 0, 614 tests (agent run); app vitest exit 0, 181, node madhoob-harness/scripts/release.mjs --check exit 0 at version 34 (my run)
