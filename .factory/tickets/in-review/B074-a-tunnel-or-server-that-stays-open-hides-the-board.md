---
id: B074
title: A tunnel or server that stays open hides the board: the stop hook says to wait and the agent stops with free work
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.factory/hooks/engine.mjs, madhoob-harness/test/stop-hook.test.mjs]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A background shell that stays open for hours (a tunnel, a dev server) must not make the stop hook
say "Waiting on background work". The agent must hear about the free work on the board.

## Found

Forge session 1d6487af, 2026-11-15 07:44 UTC. The session kept one background shell: "Keep the
k3s tunnel open, restart when it drops". The board had 14 tickets in progress and `next` returned
B050. At each stop the hook printed "Waiting on background work: Keep the k3s tunnel open... No
other action is needed." The agent stopped for 8.6 hours and the user asked "why did we stop the
work?". The hook state showed 5 health checks of the tunnel (`keep-going-checked-*`).

Cause: the engine counts each background job as work that reports back. Only a todo ticket beyond
the job count was pushed. Work in progress behind a tunnel was a pause for ever.

## Done when

- [x] A shell that the agent kept at 2 timeout checks is a service: the next stop is pushed with
      the free ticket, proved by the test "B074" in `test/stop-hook.test.mjs`
- [x] A subagent beside the service is still a pause, and the wait line names the subagent alone
- [x] The health check of the service continues with its doubled wait
- [ ] The Forge project has the version with the fix (rollout waits for the user's go)

## Steps

- [x] Reproduce: the Forge transcript and its hook state
- [x] Find the cause
- [x] Make the smallest fix
- [x] Add a test

## Checks

- 2026-11-15 green: nice npm test (repo root, 784 of 784), node madhoob-harness/scripts/release.mjs --check

## Commits

- 924bdd9 B074 Harness version 51: a server or tunnel that stays open does not hide the board
- ce2450b B074 The third measurement, and the ticket text
