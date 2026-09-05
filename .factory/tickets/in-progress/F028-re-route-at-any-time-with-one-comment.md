---
id: F028
title: Re-route at any time with one comment
milestone: M6
blocked-by: [F026]
waiting-on:
owner: agent
---

## Goal

A person overrules the route with one comment, at any time: "route to <name>" on any open AIPick
ticket, before or after work started.

## Done when

- [ ] A comment "route to <name>" from anyone but Factory moves the ticket: the old session is told to cancel its harness tickets for that Orbit key, the new session gets the brief, the label `codebase:<name>` changes, and the ticket gets "Re-routed to <name>". Proved by a test.
- [ ] The comment is read on every open AIPick ticket, not only on a waiting one. A comment that names an unknown codebase gets an answer that lists the known ones. Proved by a test.
- [ ] One real AIPick ticket on the runner is moved from todo to orbit and back, with the comments and the two sessions' reactions in the evidence.
- [ ] `npm test` green.

## Notes

## Checks

- 2026-09-05 green: npm test
