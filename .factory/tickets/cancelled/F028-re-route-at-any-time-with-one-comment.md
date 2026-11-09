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
- [ ] One real AIPick ticket on the runner is moved between two test codebases other than Orbit and back, with the comments and the two sessions' reactions in the evidence.
- [ ] `npm test` green.

## Notes

- 2026-09-05: The user requires factory changes to stay in the bridge or cloud Harness. The remaining routing proof must not change Orbit code, UI, or schema. Use existing Orbit APIs for the ticket and its comments. This replaces Orbit as the target of the live proof.
- 2026-11-09 Cancelled in the hygiene review: same as F026: its proof box needs the bridge on the runner (D113). Code c4f7f39 is on main.

## Checks

- 2026-09-05 green: npm test

## Commits

- c4f7f39 F028: route to <name> moves an open ticket at any time
