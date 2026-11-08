---
id: F072
title: Parallel agents get a skill and a slot number
milestone: M17
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

Agents that run side by side get their own number for ports and names, and one shipped skill holds the rules that two projects learned alone.

## Done when

- [x] `./factory slot take [--as <name>]` gives the lowest free number on the machine, the same one again to the same session and name, and a dead session's number to the next caller - proved by the slot test.
- [x] `slot free` and `slot list` work, and take without a session id fails with no-session.
- [x] The `parallel-agents` skill ships with the template and is listed in the agreement, and the agreement tells the orchestrator to give each agent a slot.

## Notes

Plan: `.factory/plans/agent-speed-feedback.html`, approved on 2026-11-08 (D104 superseded). Ships in harness version 29.

## Checks

- 2026-11-08 green: nice npm test (root) - exit 0, 615/615 pass
- 2026-11-08 green: after the blind-check fixes: nice npm test (root) exit 0, 618/618; app vitest 173/173; slot race test 5 runs green

## Commits

- 5f200a8 F071 F072 F073 F074 F075 Harness v29: memory retire and archive, slots and the parallel-agents skill, the heavy setting, known red checks, cheap e2e runs and clean-up
- dc1ef4c board: memory, F071 new, F072 new
- 73e3336 F072 F071 F075 Fix the M17 check findings: one lock for slot take, memory marks only on the last line, no lost decision after a crashed supersede, slot in container names and briefs
- 7ac62da F071 F072 F073 F074 F075 The app bundle carries harness version 29
