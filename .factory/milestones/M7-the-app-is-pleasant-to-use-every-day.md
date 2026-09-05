---
id: M7
title: the app is pleasant to use every day
requires: []
---

## Goal

A person who opens the Harness app every day finds their artifacts, reads them in place, copies from what they see, signs in where they need to, and recognises the app by its icon.

## Ships when

- [ ] F033, F034, F035, F036 and C006 are in done, and one blind pass over the app found no Done-when breaker.

## Parked findings

From the F033 and F034 build on 2026-09-05.

- `FilesPanel.tsx` and `BoardPanel.tsx` still inject `marked` output without the sanitiser that F034 added in `src/renderer/src/sanitize.ts`. One-line switch each.
- In the artifacts grid, a card click shows the file in the list layout without saving the layout choice; only the toggle saves. Decide whether a click should save.
- The PDF pane paints blank in offscreen captures (Playwright, `capturePage`) while it renders on a real screen. Headless checks of the PDF pane can only assert the toolbar and the page count.

