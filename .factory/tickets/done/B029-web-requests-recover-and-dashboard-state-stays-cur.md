---
id: B029
title: Web requests recover and dashboard state stays current
milestone: M10
blocked-by: []
waiting-on:
owner: agent
session: harness-speed-state
---

## Goal

The web client recovers from connection loss and displays current board attention with bounded background work.

## Done when

- [x] Failed initial connections and unanswered requests return a bounded error.
- [x] Reconnect reloads state and never silently replays a mutation.
- [x] External ticket changes refresh the board and Needs you from consistent current data.
- [x] Background polls do not overlap, and startup avoids duplicate full project reads.
- [x] Filesystem watches exclude irrelevant trees while preserving polling fallback.
- [x] Regression tests cover disconnects, stale attention, poll overlap and watcher scope.

## Notes

## Checks

- 2026-09-12 green: npm test (111 passed), npm run typecheck (exit 0), node scripts/state-recovery-check.mjs (browser pass)

## Commits

- 80c0bda B029 Recover web requests and keep board attention current

## Evidence

- 2026-09-12 .factory/artifacts/B029-current-attention.png (local only)
- 2026-09-12 .factory/artifacts/B029-reconnected-attention.png (local only)
