---
id: M7
title: the app is pleasant to use every day
requires: []
---

## Goal

A person who opens the Harness app every day finds their artifacts, reads them in place, copies from what they see, signs in where they need to, and recognises the app by its icon.

## Ships when

- [x] F033, F034, F035, F036 and C006 are in done, and one blind pass over the app found no Done-when breaker. Blind pass on 2026-09-06: every line holds; the one deviation became B013 and is done.

## Parked findings

From the F033 and F034 build on 2026-09-05.

- `FilesPanel.tsx` and `BoardPanel.tsx` still inject `marked` output without the sanitiser that F034 added in `src/renderer/src/sanitize.ts`. One-line switch each.
- In the artifacts grid, a card click shows the file in the list layout without saving the layout choice; only the toggle saves. Decide whether a click should save.
- The PDF pane paints blank in offscreen captures (Playwright, `capturePage`) while it renders on a real screen. Headless checks of the PDF pane can only assert the toolbar and the page count.

From the blind verification on 2026-09-06 (`.factory/artifacts/verify-M7.md`). The Paste and Cut deviation became B013.

- The icon at 16 px reads as a purple mark with two light dots, not as an octopus. The user picked this candidate with its 16 px render on the plan page; a 16 px variant with a simpler shape is the fix if it matters.
- The web host also serves the `handy` state, so an authenticated browser client of the web host receives credentials.md values from the machine that runs it. Decide whether the web host masks or withholds the Credentials group.
- `Open elsewhere` shows twice for a no-viewer file, in the pane header and in the body.
- Fenced code in markdown renders as an inline pill, not a full-width block.
- Text and code views show a trailing empty numbered line for a file that ends in a newline.
- Small images render at native size in the pane; a 32 px image is a dot.
- The empty state shows two empty panels side by side.
- The Try it yourself url is truncated with an ellipsis in the strip; Open and Copy carry the whole value.
- A kept `<img src>` from sanitised markdown shows a broken-image glyph and logs a file-not-found error.

Proof rounds: 1

## Evidence

- 2026-09-06 .factory/artifacts/verify-M7.md - Blind verification of M7, 2026-09-06: every line holds, one deviation (B013), nine findings parked

From the B014 build on 2026-09-06.

- `scripts/update-check.mjs` was red before B014 and stays red at the same place: the Update harness dialog's "See what changes first" button sits outside the viewport in the headless window.
- The markdown viewer still renders a whole `.md` file; text, log and json are windowed and capped. The 8 MB text cap also applies to the Files tab editor through the shared `files:read`.
- Grid tiles show one per row at the list pane's width. A two-column grid at wider panes is a design choice to make.

- 2026-11-09 The web build logs `ReferenceError: n is not defined` in xterm `requestMode`, from the bundled `@xterm/xterm`, on the project terminal (found during F077, not caused by it).
