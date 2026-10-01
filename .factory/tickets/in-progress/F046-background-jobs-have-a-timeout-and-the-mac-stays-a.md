---
id: F046
title: Background jobs have a timeout and the Mac stays awake
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A background job never leaves an agent idle for hours, and a long job is not killed by the Mac going to sleep.

## Done when

- [ ] `AGENTS.md` requires a timeout on every background job and names what to do when it passes.
- [ ] The stop hook treats a running background job as owned work and pushes again once its stated timeout passes, proved by a test.
- [ ] `./factory verify run` runs its commands under `caffeinate -i` on macOS and runs them unchanged elsewhere, proved by a test.

## Notes

Sources: P1 and P12.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs
