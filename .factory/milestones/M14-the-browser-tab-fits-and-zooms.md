---
id: M14
title: The Browser tab fits and zooms
requires: []
---

## Goal

The page in the app's Browser tab always fills its panel, and the user can zoom that page in and out. The installed app carries the fix.

## Ships when

- [x] At every app zoom level, the Browser tab page fills its panel with no white gap, shown in screenshots.
- [x] The user zooms the Browser tab page with toolbar buttons and with Cmd + / Cmd - / Cmd 0, and the app around it does not change size.
- [x] /Applications/Harness.app runs the build with both fixes.
- 2026-11-09 Closed in the hygiene review: all tickets done or cancelled.

## Parked findings

## Evidence

- 2026-10-06 .factory/artifacts/verify-M14.json - full checks at the M14 end
