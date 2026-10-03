---
id: C031
title: Reinstall the app with the Browser tab fixes
milestone: M14
blocked-by: [B051, F051]
waiting-on: Install the built app only after the user says go - default: wait. Build ready: madhoobing-harness-ui/dist/mac-arm64/Harness.app, app.asar 84955e22764b48f1, harness 22, signed, 14/14 packaged checks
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
