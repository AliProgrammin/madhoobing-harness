---
id: C013
title: Rebuild and reinstall the local Harness app
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

Install and open Harness from the current local source.

## Done when

- [x] The current source builds and passes the signing and package checks.
- [x] The Applications copy matches the new build and opens.
- [x] Existing agent servers remain alive and the old app has a backup.

## Notes

The user asked to close and reinstall the app. Preserve app data and shared herdr servers.

The new archive matches the old installed archive: ab39c9d5754902385590f7f2684c37d56e237fca926e5f2d65c1f96a47c6ffaf.
The current checkout contains no newer app code than the old Applications copy.
The app opened from /Applications/Harness.app and displayed the existing project board and three terminal panes.
All 16 original herdr server PIDs remained alive.
Both previous bundles remain in /Users/alihussain/Library/Caches/Harness-reinstall-mD9iR4/.
An initial backup command used a duplicate relative folder and failed with "No such file or directory". The corrected command passed.

## Checks

- 2026-09-08 green: npm run dist - exit 0; signing checks and 14/14 packaged checks passed, npm run typecheck - exit 0, codesign --verify --deep --strict /Applications/Harness.app - exit 0, shasum -a 256 - installed and rebuilt app archives match, Server PID check - all 16 original servers alive

## Commits

- acc2452 C013: Rebuild and reinstall the local Harness app
