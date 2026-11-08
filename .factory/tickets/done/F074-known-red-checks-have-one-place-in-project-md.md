---
id: F074
title: Known red checks have one place in project.md
milestone: M17
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

An old red check has one written place, so each agent does not look into it again.

## Done when

- [x] The `project.md` scaffold has `## Known red checks` and `## Checks` sections.
- [x] The agreement says to list a red check from before the work there, that a listed check is not a new failure, and to remove it when it goes green - asserted in agreement.test.mjs.

## Notes

Plan: `.factory/plans/agent-speed-feedback.html`, approved on 2026-11-08 (D104 superseded). Ships in harness version 29.

## Checks

- 2026-11-08 green: nice npm test (root) - exit 0, 615/615 pass
- 2026-11-08 green: after the blind-check fixes: nice npm test (root) exit 0, 618/618; app vitest 173/173; slot race test 5 runs green

## Commits

- 5f200a8 F071 F072 F073 F074 F075 Harness v29: memory retire and archive, slots and the parallel-agents skill, the heavy setting, known red checks, cheap e2e runs and clean-up
- 7ac62da F071 F072 F073 F074 F075 The app bundle carries harness version 29
