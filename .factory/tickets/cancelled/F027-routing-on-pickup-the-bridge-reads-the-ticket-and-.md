---
id: F027
title: Routing on pickup: the bridge reads the ticket and picks the codebase
milestone: M6
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A new AIPick ticket is routed to one codebase by reading it. The bridge sends the title, the
description and each codebase's one-line description to headless Claude on the runner
(`claude -p`, on the runner's own login) and gets back one codebase, a confidence and a reason.

## Done when

- [ ] A confident answer posts "Routed to <name>: <reason>" on the ticket, adds the label `codebase:<name>`, and types the brief into that codebase's session. Proved by a test with a fake router.
- [ ] An unsure answer posts one question that lists the codebases, adds `waiting-on-requester`, and starts when a person answers with a codebase name. Proved by a test.
- [ ] The router call is one place in the bridge with a fake for tests, and a real call on the runner returns valid JSON for three real tickets: one clearly TODO, one clearly Orbit, one vague. The three tickets and the three answers are in the evidence.
- [ ] A router failure (no JSON, timeout) is treated as unsure, never as a route. Proved by a test.
- [ ] `npm test` green.

## Notes
- 2026-11-09 Cancelled in the hygiene review: waits on the F026 token. D113 removes the runner, so the person-answer proof cannot run. Code 49f77d2 is on main.

## Commits

- ae9dda2 board: F027 and F029 freed, F026 code landed
- 49f77d2 F027: the router picks the codebase for an inbox ticket, or asks
- ad65b21 F027: one period after the router's reason
- c569377 F027: routing proof on three real tickets, to in-review
- 2cba1cc board: F027 waits on the Factory token

## Checks

- 2026-09-05 green: npm test, node --test factory-bridge/test/*.test.mjs

## Evidence

- 2026-09-05 .factory/artifacts/F027-routing.md - three real tickets routed: todo, orbit, unsure
