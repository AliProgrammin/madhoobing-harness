---
id: M17
title: Agents work faster in parallel without lost time
requires: []
---

## Goal

Agents lose less time to memory merges, collisions, the heavy-job queue, old red checks and slow e2e runs, and they stop the containers they start. The plan is `.factory/plans/agent-speed-feedback.html`, approved on 2026-11-08 (D104 superseded).

## Ships when

- [x] H1: `./factory memory retire <id> "<why>"` removes a line from the index. Superseded and retired entries live in `.factory/memory-archive.md`, and `memory show` still finds them. Proved by tests.
- [x] H2: the `parallel-agents` skill ships, and `./factory slot take` gives each live session a free number. Proved by tests.
- [x] H3: `heavy: N` in `.factory/config` lets N heavy checks run at one time on one machine. The default stays 1. Proved by tests.
- [x] H4: the `project.md` scaffold has `## Known red checks`, and the agreement says how to use it.
- [x] H5: the agreement and `browser-qa` say how to keep e2e runs cheap and how to stop the containers and processes an agent started.
- [x] Harness version 29, with hashes, mirrors and the template lock in step. `nice npm test` in `madhoob-harness` exits 0.
- [x] Version 29 is in the app bundle. It goes to orlan-claude and Agentic-lab after a hand check of their uncommitted harness files.

## Parked findings

- 2026-11-08 The heavy lock (F067 code) takes back a dead holder's lock with the same rename-then-link steps that let two slot takers win one slot (found by the M17 blind check, fixed for slots in F072). Under a race of 3 or more waiters on a dead lock, two heavy checks can run in one place. Low impact: one more heavy check runs at a time. Fix: the same lock folder that slot take now uses.
