---
id: F075
title: E2e runs are cheap and agents stop what they start
milestone: M17
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

E2e runs cost seconds to minutes on a ticket, and agents stop the containers and processes that they start.

## Done when

- [x] The agreement says that an e2e run uses the stack that already runs and runs only the specs of the changed surface - asserted in agreement.test.mjs.
- [x] The agreement says that an agent stops the containers and processes it started, but not a stack that other agents still use - asserted.
- [x] `browser-qa` says to reuse a running stack, to use the slot's ports, and has the step "Stop what you started".

## Notes

Plan: `.factory/plans/agent-speed-feedback.html`, approved on 2026-11-08 (D104 superseded). Ships in harness version 29.

## Checks

- 2026-11-08 green: nice npm test (root) - exit 0, 615/615 pass
- 2026-11-08 green: after the blind-check fixes: nice npm test (root) exit 0, 618/618; app vitest 173/173; slot race test 5 runs green

## Commits

- 5f200a8 F071 F072 F073 F074 F075 Harness v29: memory retire and archive, slots and the parallel-agents skill, the heavy setting, known red checks, cheap e2e runs and clean-up
- 73e3336 F072 F071 F075 Fix the M17 check findings: one lock for slot take, memory marks only on the last line, no lost decision after a crashed supersede, slot in container names and briefs
- 7ac62da F071 F072 F073 F074 F075 The app bundle carries harness version 29
