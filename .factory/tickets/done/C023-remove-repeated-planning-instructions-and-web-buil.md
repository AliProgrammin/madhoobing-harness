---
id: C023
title: Remove repeated planning instructions and web builds
milestone: M10
blocked-by: []
waiting-on:
owner: agent
session: harness-speed-docs
---

## Goal

Approved work starts without repeated planning, and a tested web build can serve several checks.

## Done when

- [x] Grilling starts from repository evidence and settled decisions and stops when remaining uncertainty cannot change the task.
- [x] Clear approved tickets bypass another planning round, while safety and approval boundaries remain.
- [x] Repeated agreement text moves to existing on-demand skills without losing scope, authority or verification rules.
- [x] Standalone milestone checks still build by default, and a test-only path checks an explicitly prepared build.
- [x] A local measurement protocol compares accepted outcomes under matched scope and records rework, cost and time.

## Notes

## Checks

- 2026-09-12 green: node --test test/instructions.test.mjs (6 passed), npm test (UI: 111 passed), npm run build (exit 0), npm run check:milestones:built (browser pass)

## Commits

- ea0b421 C023 Cut repeated planning and reuse matching web builds
