---
id: C035
title: Build and install the Harness app with harness version 27
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

The installed /Applications/Harness.app carries harness version 27. The user said go on 2026-11-04 (meets D114).

## Done when

- [x] `npm run dist` exits 0, with the signing checks and the packaged checks green.
- [x] `codesign --verify --deep --strict /Applications/Harness.app` exits 0, and the installed `app.asar` hash matches the build.
- [x] The project herdr servers are the same before and after the install.
- [x] Harness runs from /Applications and its bundled CLI is version 27.

## Notes

Old app kept at /Applications/Harness-backup-2026-11-04.app.

## Checks

- 2026-11-04 green: npm run dist - exit 0, 4 signing PASS, 14/14 packaged checks, codesign --verify --deep --strict /Applications/Harness.app - exit 0; app.asar 264444ed54a50647 installed matches the build, herdr project servers 11336 57254 74623 74739 84856 alive before and after; Harness runs as PID 73360; bundled CLI VERSION 27

## Commits

- 78d9d88 board: memory, C035 new
