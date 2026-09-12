---
id: B028
title: Project terminals have stable distinct identities
milestone: M10
blocked-by: []
waiting-on:
owner: agent
session: harness-speed-terminal
---

## Goal

Each project connects to its own terminal session without losing existing panes.

## Done when

- [x] Projects with equal basenames, sanitized names, or long prefixes get distinct session identities.
- [x] Terminal launch and all project socket consumers use the same identity.
- [x] Existing legacy sessions remain accessible only after their project ownership is checked, without killing or renaming live sessions.
- [x] Pane polling groups shared sockets and uses bounded concurrency.
- [x] Tests reproduce the collisions and prove isolation and legacy behavior.

## Notes

## Checks

- 2026-09-12 green: npm test -- test/session-identity.test.ts test/build-proof.test.ts test/api.test.ts (10 passed), npm run typecheck (exit 0)

## Commits

- 447a701 B028 Keep project terminal sessions distinct and preserve legacy panes
