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
