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

- [ ] Something you can observe being true or false
- [ ] Another one

## Notes


## Goal

The installed /Applications/Harness.app carries F054, F056, F057 and F058. The user said go on 2026-10-25 ("lets deploy the changes we made"), which meets D114.

## Done when

- [ ] `npm run dist` exits 0, with the signing checks and the packaged checks green.
- [ ] `codesign --verify --deep --strict /Applications/Harness.app` exits 0, and the installed `app.asar` hash matches the build.
- [ ] The herdr server PIDs are the same before and after the install.
- [ ] Harness runs from /Applications after the install.

## Notes

Follow the `mac-runtime-access` skill: record herdr PIDs, quit Harness, check that all app processes ended, copy and check the new app, move the old app to a backup, open Harness. Do not reset privacy settings. F057 reaches a herdr session only after that session starts again; that needs the user.
