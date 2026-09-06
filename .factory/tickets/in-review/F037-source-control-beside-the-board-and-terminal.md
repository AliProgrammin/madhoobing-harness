---
id: F037
title: Source Control beside the board and terminal
milestone: 
blocked-by: []
waiting-on: Click Allow on the macOS prompt for Harness to access Documents. Final installed-app Git verification is waiting on that privacy decision; package checks pass and existing herdr servers remain alive.
owner: agent
session: 01a0774a-ffff-7d32-acf1-b08bdabc57a6
---

## Goal

Show a usable Source Control panel between the project board and herdr terminal while agent sessions continue.

## Done when

- [x] A Source Control toggle shows and hides the panel and retains its state after reopening.
- [x] The selected repository shows changed files, staged files, branch, and outgoing commits from real Git data.
- [x] A file opens its staged or unstaged diff, including clear binary and size-limit states.
- [x] Stage and unstage actions affect the named files only. A commit uses the reviewed staged snapshot and the user Git identity. Trusted repository hooks retain normal Git behavior and are disclosed in the panel.
- [x] Concurrent agent changes refresh and do not silently enter a reviewed commit.
- [x] Empty repositories, conflicts, no upstream, unusual filenames, and Git failures show usable states.
- [x] Desktop and web use the same API. A large changes list remains responsive, and narrow windows retain access to the toggle.
- [x] The app builds and packages without stopping existing agent sessions. Real Git and browser checks pass.

## Notes


Approved from the prior proposal and reference screenshot. Start with changed files, diffs, staging, commits, and outgoing commits. The commit graph remains a later extension. Use existing Harness fonts and colors, a compact change list, and a diff under the selected file. Do not push or discard files from this panel. User owns commit actions.

## Verification notes

The first full test pass found the expected handler list still at 41 channels: `expected ... to deeply equal ...`. Updated that contract test for five Git routes. The next full run passed all 84 tests. Independent review found the automatic commit snapshot refresh and trailing whitespace root handling. Both are fixed and rechecked. Trusted Git hooks retain their normal behavior; the panel states this.

Desktop, web, and packaged Source Control runs each passed 15 checks. The fixture had more than 1,500 files. The package smoke run passed 14 checks. Light, dark, and narrow views were inspected.

## Checks

- 2026-09-06 green: npm run typecheck - exit 0, npm test - 84 tests passed, npm run build - exit 0, npm run check:source-control - 15 passed, HARNESS_SOURCE_WEB=1 npm run check:source-control - 15 passed, npx electron-builder --mac --dir - exit 0, codesign --verify --deep --strict dist/mac-arm64/Harness.app - exit 0, HARNESS_PACKAGE=dist/mac-arm64/Harness.app/Contents/MacOS/Harness npm run check:source-control - 15 passed, npm run check:packaged - 14 passed

Installed-window verification found a saved 1100-pixel terminal could cover the Source toggle when the panel was closed. The tab group now scrolls within the board width in both states. The browser fixture now sets that saved width at a 1440-pixel viewport.

The first installed build requested Documents access again. TCC logged a changed code requirement and a new Documents prompt. All 13 original shared herdr server PIDs remained alive. User was asked to select Allow on the macOS prompt.

## Evidence

- 2026-09-06 madhoobing-harness-ui/.factory/artifacts/e2e/F037-source-control.png - Packaged Source Control with a large real Git fixture (local only)
- 2026-09-06 madhoobing-harness-ui/.factory/artifacts/e2e/F037-source-control-dark.png - Dark theme (local only)
- 2026-09-06 madhoobing-harness-ui/.factory/artifacts/e2e/F037-source-control-narrow.png - Narrow window (local only)
- 2026-09-06 .factory/artifacts/verify-F037.md

## Commits

- 057173d F037 add Source Control beside the board and terminal

Final build is installed in `/Applications/Harness.app`. Original app backup: `~/Library/Caches/Harness-recovery/F037/Harness.app`. Harness was closed before each replacement and reopened without diagnostic flags. All 13 original shared herdr server PIDs remained alive. The installed Source toggle works with the saved wide terminal. Live Git verification timed out at `Reading repository...` because the final build is waiting for the macOS Documents permission prompt. This is a user dependency, not a green installed-project check.
