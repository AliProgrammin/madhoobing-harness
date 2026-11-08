---
id: B059
title: The dock terminal scrolls at native speed
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

The dock terminal moves one line for each line-height that the wheel or trackpad travels, as a native terminal does. The user reported on 2026-11-08 that scrolling is slow.

## Done when

- [x] `node scripts/wheel-speed-check.mjs` in the app scrolls a herdr pane within 3 lines of the native distance for a slow swipe, mouse notches and a fast flick. Before the fix: mouse 0.46x, flick 0.71x.
- [x] The dock checks pass 21/21, also the wheel and scrollback checks.
- [x] A check run leaves no herdr server running.

## Notes

Cause: xterm 6 sends one wheel report per wheel event however far it went, and cuts trackpad movement to 30%. Herdr moves 3 lines per report. Fix: `src/shared/terminal-wheel.ts` and a custom wheel handler in `Dock.tsx`.
The checks named the herdr session after the project folder. The app names it `h-<name>-<hash>`, so the wheel checks read an empty session, and each run left the real session running. `scripts/_fixture.mjs` now has `sessionName` and `stopSession`.
Not changed: `scripts/scroll-repro.mjs` and `scripts/_wheel.mjs`, old one-off repro scripts on `project9-lxin-lklrg`.

## Checks

- 2026-11-08 green: node scripts/wheel-speed-check.mjs - exit 0: swipe 12/14, mouse 21/24, flick 48/49 lines, dock-check 21/21, review 13/13, evidence 16/16, skills 23/23, update 40/40, create-check exit 0; herdr servers 2 before and 2 after, npm run typecheck - exit 0; vitest 173/173

## Commits

- 4c8b382 B059 The dock terminal scrolls at native speed
- 3d0769d B059 board: in review
