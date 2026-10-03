---
id: C031
title: Reinstall the app with the Browser tab fixes
milestone: M14
blocked-by: [B051, F051]
waiting-on:
owner: agent
---

## Goal

The installed Harness app runs the build with B051 and F051.

## Done when

- [ ] `npm run dist` exits 0 with the packaged checks.
- [ ] `codesign --verify --deep --strict /Applications/Harness.app` exits 0 and the installed `app.asar` matches the build.
- [ ] The old app is backed up, herdr servers keep running, and the reopened app shows the fixes in a screenshot.

## Notes

Same steps as C029.
