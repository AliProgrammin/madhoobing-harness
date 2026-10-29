---
id: B055
title: Terminal fits the visible dock area with no cut columns or rows
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

The dock terminal shows every column and every row that the shell writes.

## Done when

- [x] In the app, the right edge of the terminal shows the last column of each wrapped line, with no cut characters.
- [x] In the app, the bottom row of the terminal shows in full.
- [x] The terminal grid width plus the padding is not more than the width of `.term-host`, measured in the running app.

## Notes

Cause: `*{box-sizing:border-box}` makes the computed `width` of `.term-host` include its padding
(8px left, 4px right, 6px top, 4px bottom). `FitAddon.proposeDimensions` reads that width and
removes only the padding of the `.xterm` element, which is 0. So the terminal gets about 12px too
much width and 10px too much height, and `overflow:hidden` hides it.

Fix: put the padding on `.term-host .xterm`. `FitAddon` removes that padding.

## Checks

- 2026-10-29 green: npx electron-vite build, node scripts/dock-check.mjs (fit check green; 5 herdr folder and scroll checks also red on the old CSS), npm run typecheck

## Commits

- efb55ac B055 Terminal fits the visible dock with no cut columns or rows
- 26eb933 B055 board: in review
