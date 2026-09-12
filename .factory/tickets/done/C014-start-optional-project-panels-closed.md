---
id: C014
title: Start optional project panels closed
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

Source Control and the Try it yourself and credentials box start closed when a project opens.

## Done when

- [x] Both panels start closed, including with an old saved Source Control visibility value.
- [x] Both toggle buttons still open and close their panels.
- [x] Reopening a project starts with both panels closed.
- [x] The installed app shows this default and retains the terminal folder fix.

## Notes

The user requested these defaults after the terminal folder fix. Preserve terminal sessions. Update the existing panel checks and install the signed build.

## Checks

- 2026-09-08 green: npm run build - exit 0, npm run typecheck - exit 0, npm test - exit 0, 87/87, node scripts/handy-check.mjs - exit 0, 18/18, node scripts/source-control-check.mjs - exit 0, 16 checks, node scripts/source-control-check.mjs --web - exit 0, 16 checks, npm exec electron-builder -- --mac - exit 0, npm run check:signing - exit 0, npm run check:packaged - exit 0, 14/14, codesign --verify --deep --strict /Applications/Harness.app - exit 0, git diff --check - exit 0

## Commits

- 7acbc02 C014: Start Source Control and project notes closed

## Evidence

- 2026-09-08 .factory/artifacts/verify-C014.md
