---
id: B034
title: Bridge hygiene for text and secrets
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

Text from Orbit cannot inject control bytes into a session, and the bridge does not post secrets to Orbit.

## Done when

- [ ] Control characters `[\x00-\x1f\x7f]` except newline are stripped before text is typed into a session, proved by a test.
- [ ] The bridge no longer posts raw pane text, and a refused command is posted as its rule and first word only, proved by a test (audit S9).

## Notes

Risk: high. Files under `factory-bridge/`. The user allowlist stays deferred (D110).

## Checks

- 2026-10-01 green: node --test factory-bridge/test/*.test.mjs

## Commits

- 570289b B034: the bridge types no control bytes and posts no pane text
- 4f6642c board: B033 to in-review, B034 to in-review

## Evidence

- 2026-10-01 .factory/artifacts/B034-bridge-drive.log (local only)
- 2026-10-01 .factory/artifacts/verify-B033-B034.md
