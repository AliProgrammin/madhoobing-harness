---
id: B016
title: Keep automation color settings out of interactive terminals
milestone: 
blocked-by: []
waiting-on: Install the verified color fix and restart the affected server after the active Batelco run ends. The current agent still has NO_COLOR=1; do not interrupt its work.
owner: agent
session: 01a0774a-ffff-7d32-acf1-b08bdabc57a6
---

## Goal

A Harness terminal uses color even when automation starts the app with NO_COLOR=1.

## Done when

- [ ] A real new terminal has no NO_COLOR value when its parent app has NO_COLOR=1.
- [ ] The terminal reports at least 256-color support.
- [ ] Existing active agent work continues without interruption.
- [ ] The report distinguishes the prepared fix from the active session environment.

## Notes


Reproduction: affected Claude PID 724 has NO_COLOR=1, TERM=xterm-256color, and COLORTERM=truecolor. The user screenshot shows suppressed application colors. C009 and B015 did not check inherited color settings.

## Checks

- 2026-09-06 green: UI: npm run build, UI: npm run typecheck, UI: node scripts/dock-check.mjs - 16 passed, UI: npm test - 68 passed, UI: npx electron-builder --mac --dir, UI: codesign --verify --deep --strict dist/mac-arm64/Harness.app

## Commits

- c607273 B016: keep automation color suppression out of agent terminals

## Evidence

- 2026-09-06 .factory/artifacts/B016-color-review.md
- 2026-09-06 .factory/artifacts/B016-dock.log (local only)
- 2026-09-06 .factory/artifacts/B016-package.log (local only)
- 2026-09-06 .factory/artifacts/B016-tests.log (local only)
