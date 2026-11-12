---
id: F082
title: Done means the agent saw it work
milestone: M19
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A ticket for something a user sees is done only after the agent saw it work on the named environment, with evidence.

## Done when

- [ ] `./factory ticket move <id> done` warns when a "Done when" line names an environment (a url, live, staging, production, dev) and the ticket has no evidence file linked. It does not refuse. Proved by a test.
- [ ] The agreement says: exit code 0 proves the command, not the feature. For a user-facing line, one real run on the environment, with a screenshot or a log as evidence. After 2 failed fix rounds on the same problem, change the design and say so.
- [ ] The `browser-qa` skill names the evidence step.

## Notes

- Evidence: corrections-study.md (28 corrections: it said done and it was not), session-22b77fdb.md (the live app was checked with curl only; the user found that every browser form failed).

## Commits

- 1c2acfa F080 F081 F082 F083 board: milestone M19, batch A tickets
- 5a4d0eb board: F080 to in-progress, F081 to in-progress, F082 to in-progress
- 7fd077b F080 F081 F082 F083 Harness version 34: guidelines with a mechanism behind each one
- f7b746e F080 F081 F082 F083 Record the verification receipts of harness version 34

## Checks

- 2026-11-12 green: my test in a temp project: the mechanism prints its hint or warning and the command still works, ./factory verify run --heavy nice npm test exit 0, 614 tests (agent run); app vitest exit 0, 181, node madhoob-harness/scripts/release.mjs --check exit 0 at version 34 (my run)
