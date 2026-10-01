---
id: F047
title: factory status and a status line
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The user sees in one command what runs, what is left, and what needs them, and a turn that ends on a wait says so in one line.

## Done when

- [ ] `./factory status` prints the in-progress tickets and their sessions, the open ticket count per active milestone, a time estimate from the median time of done tickets, and every `waiting-on` question, proved by a test.
- [ ] `./factory status --json` returns the same data.
- [ ] The stop hook, when it allows a stop on a running job or a wait, adds one fixed line: what it waits on and that no action is needed.
- [ ] `./factory help` lists status.

## Notes

Source: P3. The app panel is deferred until a mock (D110).

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 0510de8 F047 Add factory status
- 37a6d99 B038 B039 B040 B041 F047 Keep CR files, user hooks and live sessions; say what an allowed stop waits on
- 39721df B041 F047 Merge main; the agreement names what refreshes a heartbeat and the stop hook's wait line
