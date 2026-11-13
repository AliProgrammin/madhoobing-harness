---
id: B065
title: A stopped helper agent does not stop the goal
milestone: M21
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

An agent continues the goal when a helper agent is stopped.

## Why

On 2026-11-12 at 18:40Z in docker-manged-agent, Claude Code recorded "2 background agents were
stopped by the user" 28 seconds after the launch. The user was asleep. The agent asked "Did you stop
them on purpose?", recorded waits and stopped for the night. The agreement covered an agent that
"stalls or dies", not one that "is stopped".

## Done when

- [ ] The agreement says: when a subagent stalls, dies or is stopped, resume it once, respawn it once, then do the work yourself. A stopped agent does not stop the goal. Only the user's word or `./factory pause` does. Do not wait to ask about it. A test proves each sentence.
- [ ] The agreement stays under its size limit in `test/guidelines.test.mjs`.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 41.

## Commits

- 26de81e B065 F090 F091 F092 F093 board: milestone M21 and its tickets; decision D155
- 2dc8f1d B065 F090 F091 F092 F093 Harness 41: the brief, size, decision matches, board ids in product text
- ad2167d B065 F090 F091 F092 F093 board: in review, with the checks of version 41

## Checks

- 2026-11-13 green: 2026-11-13 green: factory verify run --heavy --label v41 'nice npm test' at the repo root: exit 0, 672/672 pass (receipt .factory/artifacts/verify-v41.json), node madhoob-harness/scripts/release.mjs --check: exit 0
