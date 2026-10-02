---
id: C029
title: Rebuild, reinstall and restart the Harness app
milestone: M13
blocked-by: [B047, B048, C028]
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The installed Harness app runs the current source, with version 21 of the harness embedded.

## Done when

- [ ] `npm run dist` in `madhoobing-harness-ui` exits 0, with the signing and packaged checks.
- [ ] `codesign --verify --deep --strict /Applications/Harness.app` exits 0, and the installed `app.asar` hash matches the build.
- [ ] The old bundle is kept as a backup. The running app was quit before the install and is open again after it.
- [ ] herdr sessions are not stopped, so running agents (this session too) keep working.
- [ ] The app opens every registered project.

## Notes

Follow the `mac-runtime-access` skill and C026. Do not reset privacy settings.

## Checks

- 2026-10-02 green: npm run dist - exit 0, 14/14 packaged checks, codesign --verify --deep --strict /Applications/Harness.app - exit 0, shasum app.asar - installed e1eaa0903e766f7b matches the build, herdr server PIDs 3172 3571 33941 88201 alive before and after

## Commits

- 4be2dcb C029 Bundle harness version 21 into the app

## Evidence

- 2026-10-02 .factory/artifacts/C029-installed-app.png (local only)
