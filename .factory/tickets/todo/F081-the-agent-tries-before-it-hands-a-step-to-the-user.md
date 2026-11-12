---
id: F081
title: The agent tries before it hands a step to the user
milestone: M19
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Before a step goes to the user, the agent tries its own tools and says what failed. For an app that the project built, the agent makes its own test account and test data.

## Done when

- [ ] `./factory ticket wait <id> "..." --tried "<what I tried>"` records the text on the ticket. Without `--tried` the command still works and prints a warning that asks for it. Proved by a test.
- [ ] The agreement says: for an app the project built, the agent creates the test account, stores it in `.factory/credentials.md`, and signs in headless. It asks the user only for the user's own accounts. A real form submit in a browser is needed before a user-facing change is called live.
- [ ] The `project.md` scaffold has a section "## Access" (each login: state, expiry, how it renews), and the handoff rule in the agreement says to show it before the user leaves.
- [ ] The report field for what needs the user shows the tried text.

## Notes

- Evidence: session-22b77fdb.md (the agent asked the user 5 times in 7 hours to make test data: "I do not type passwords into sites" was no rule), corrections-study.md (16 corrections), compare-process.md (18 manual steps against 6 to 8).
