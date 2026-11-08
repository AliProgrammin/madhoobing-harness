---
id: F073
title: The heavy-job limit is a setting for each machine
milestone: M17
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

A fast machine can run more than one heavy check at a time, and the laptop stays at 1.

## Done when

- [x] `heavy: 2` in `.factory/config` lets 2 `verify run --heavy` calls run at one time and makes a third wait - proved by a test.
- [x] `FACTORY_HEAVY` overrides the config on one machine, and a bad value fails with bad-config - proved by a test.
- [x] Without a setting the limit stays 1, and all F067 and B058 heavy tests still pass.
- [x] The config template, the verify help and the agreement name the setting.

## Notes

Plan: `.factory/plans/agent-speed-feedback.html`, approved on 2026-11-08 (D104 superseded). Ships in harness version 29.

## Checks

- 2026-11-08 green: nice npm test (root) - exit 0, 615/615 pass
- 2026-11-08 green: after the blind-check fixes: nice npm test (root) exit 0, 618/618; app vitest 173/173; slot race test 5 runs green

## Commits

- 5f200a8 F071 F072 F073 F074 F075 Harness v29: memory retire and archive, slots and the parallel-agents skill, the heavy setting, known red checks, cheap e2e runs and clean-up
- 7ac62da F071 F072 F073 F074 F075 The app bundle carries harness version 29
