---
id: C031
title: Reinstall the app with the Browser tab fixes
milestone: M14
blocked-by: [B051, F051]
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The installed Harness app runs the build with B051 and F051.

## Done when

- [ ] `npm run dist` exits 0 with the packaged checks.
- [ ] `codesign --verify --deep --strict /Applications/Harness.app` exits 0 and the installed `app.asar` matches the build.
- [ ] The old app is backed up, herdr servers keep running, and the reopened app shows the fixes in a screenshot.

## Notes

Same steps as C029.

## Checks

- 2026-10-06 green: codesign --verify --deep --strict /Applications/Harness.app - exit 0, shasum app.asar - installed 84955e22764b48f1 matches the build, 7 herdr servers alive before and after, Harness running as PID 98163

## Commits

- 26da03c M14 B051 F051 done; C031 waits for the user's go
- 78b0b14 C031 Bundle harness version 22 into the app build
- cf4a187 M14 C031 build ready, waits for the user's go
