---
id: C018
title: Add the separate yas Claude profile on cloud
milestone: M9
blocked-by: []
waiting-on:
owner: agent
session: 01a0868f-7c2d-7d13-8aea-19cdb9ff1acf
---

## Goal

The cloud user can launch yas with its own Claude account profile.

## Done when

- [x] yas is available in a fresh cloud shell and forwards Claude CLI arguments.
- [x] yas selects a private profile separate from ccp and ccw and does not inherit account token environment overrides.
- [x] Existing ccp and ccw launchers and account files remain unchanged.
- [x] The user receives the exact sign-in command, and auth status reports the profile state without credentials.

## Notes

The user approved this work in chat on 2026-09-09. Preserve existing project work and accounts. Record only non-secret evidence.

## Checks

- 2026-09-09 green: node --test factory-bridge/test/yas.test.mjs - exit 0, 3/3, fresh cloud interactive shell launcher and sanitized auth checks - exit 0

## Evidence

- 2026-09-09 .factory/artifacts/C018-yas-cloud-proof.md - The separate launcher and account-state proof
- 2026-09-09 .factory/artifacts/M9/C018-launcher-proof.sh

## Commits

- a43103a C018 record the yas cloud proof
