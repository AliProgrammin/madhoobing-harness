---
id: F071
title: Memory decisions retire into an archive
milestone: M17
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

An agent frees a memory index line without a merge: retire removes a decision that is no longer true, and old entries live in an archive.

## Done when

- [x] `./factory memory retire <id> "<why>"` removes the line from the index and refuses a missing reason, a missing id and a second retire - proved by the test "memory retire takes a decision out of the index".
- [x] Superseded and retired entries move to `.factory/memory-archive.md` with every word, and `memory show` still finds them - proved by the supersede and retire tests.
- [x] `memory migrate` moves the inline superseded entries of a file from before version 29 once - proved by its test.
- [x] The full index error, the help, the agreement and `harness-cli` name retire and say not to merge unrelated decisions.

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
