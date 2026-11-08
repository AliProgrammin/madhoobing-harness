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

## Commits

- 5f200a8 F071 F072 F073 F074 F075 Harness v29: memory retire and archive, slots and the parallel-agents skill, the heavy setting, known red checks, cheap e2e runs and clean-up
