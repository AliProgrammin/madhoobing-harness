---
id: C033
title: Build and install the Harness app with F054, F056, F057 and F058
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

One sentence on what has to become true.

## Done when

- [x] Something you can observe being true or false
- [x] Another one

## Notes


## Goal

The installed /Applications/Harness.app carries F054, F056, F057 and F058. The user said go on 2026-10-25 ("lets deploy the changes we made"), which meets D114.

## Done when

- [x] `npm run dist` exits 0, with the signing checks and the packaged checks green.
- [x] `codesign --verify --deep --strict /Applications/Harness.app` exits 0, and the installed `app.asar` hash matches the build.
- [x] The herdr server PIDs are the same before and after the install.
- [x] Harness runs from /Applications after the install.

## Notes

Follow the `mac-runtime-access` skill: record herdr PIDs, quit Harness, check that all app processes ended, copy and check the new app, move the old app to a backup, open Harness. Do not reset privacy settings. F057 reaches a herdr session only after that session starts again; that needs the user.

## Checks

- 2026-10-25 green: npm run dist - exit 0, 4 signing checks and 14/14 packaged checks; codesign --verify --deep --strict /Applications/Harness.app - exit 0; app.asar 5a5894c7f1b4b243 installed matches the build; herdr servers 11336 74623 74739 84856 98807 alive before and after; Harness runs as PID 199

## Commits

- 4e66277 C033 board: in progress
