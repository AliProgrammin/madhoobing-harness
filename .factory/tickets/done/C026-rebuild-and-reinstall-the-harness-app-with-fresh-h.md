---
id: C026
title: Rebuild and reinstall the Harness app with fresh herdr sessions
milestone: M11
blocked-by: []
waiting-on:
owner: agent
session: 74dad94f-fd48-4c7c-99f7-5607d6b84489
---

## Goal

The installed Harness app runs the current source and every project opens in a fresh hashed herdr session.

## Done when

- [x] `npm run dist` in madhoobing-harness-ui passes the signing and packaged checks, and `codesign --verify --deep --strict` passes on the new bundle.
- [x] The running Harness app is quit, the old herdr sessions named after projects (Agentic-lab, atlas-platform, marketing-folder, igrafx-trial, madhoobing-harness-ui) are stopped, and their socket folders are gone.
- [x] The old app bundle is kept as a backup, and /Applications/Harness.app matches the new build by archive hash.
- [x] Harness opens from /Applications, and each registered project opens a terminal in a session named `h-<name>-<hash>` with the project folder as its cwd.
- [x] The harness session that runs this work is not stopped.

## Notes

Decision D106: the user chose fresh sessions. Follow the mac-runtime-access skill for the install order. Record the PIDs before quitting. Do not reset privacy settings.

## Commits

- 86ec831 Carry the C026 board durability commands into the source CLI
- f9b1751 README leads with the diagram and an npx install path; root package.json makes npx work
- 1db76db The harness runs its own board, and M1 is filed
- d04aca7 board: C026 to in-progress
- 421d48b C026 Rebuild and reinstall the Harness app with fresh herdr sessions

## Checks

- 2026-09-12 green: npm run dist - exit 0, signing checks and 14/14 packaged checks passed, codesign --verify --deep --strict /Applications/Harness.app - exit 0, shasum -a 256 app.asar - installed 7483ead85adb2e66 matches the build
- 2026-09-12 green: herdr session list - Agentic-lab opens in h-Agentic-lab-f3d00614aeb5e5831a36c9ef with cwd /Users/alihussain/Documents/Projects/Agentic-lab
