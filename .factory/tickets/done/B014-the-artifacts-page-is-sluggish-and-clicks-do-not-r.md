---
id: B014
title: The artifacts page and its grid/list toggle stay fast with thousands of artifacts
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

A project with thousands of artifacts, big text files and agents writing while you look, keeps the artifacts page fast: the list appears at once, a click answers at once, and the machine stays cool.

## Done when

- [x] Against a project with 2,700 or more listed artifacts (Agentic-lab has 2,692 listed of 5,589 files, 2.8 GB): the Artifacts tab shows its first rows within 150 ms of the click, the page holds fewer than 2,000 DOM nodes at any scroll position, and no task blocks the renderer for more than 50 ms on open, on scroll, or on a row click. Measured headless with the scratch script and recorded on the ticket.
- [x] The grid/list toggle switches the left pane only: grid is a pane of tiles beside the same viewer, list is the grouped tree beside it. The switch completes within 200 ms with 2,700 items, a click on a tile or a row selects the file and never changes the layout, and the choice is kept. A click on any row or tile shows the pane within 100 ms for a file the viewer handles, measured the same way.
- [x] Grid mode shows thumbnails only for cards in view, and each thumbnail is a small image made in the main process from the file, cached by path and mtime, never the full-size file. With 1,100 images the grid opens in under 500 ms and decodes fewer than 40 images at first paint.
- [x] A text, log or JSON file over 2 MB or over 5,000 lines opens within 300 ms showing its first 5,000 lines with a control to show the rest, and a file the size of the 64 MB archives is never read into memory by a click. `files:read` refuses a text file over 8 MB with a message naming Open elsewhere.
- [x] While agents write into `.factory/artifacts/`, the list refreshes at most once every 2 seconds and only the list re-renders, not the viewer; the board's state pushes do not re-render the artifacts list. Proved by a test or a measured run with a writer loop.
- [x] `npx vitest run`, `npm run typecheck` and `npm run build` green, and the F033 and F034 headless checks still pass on the small projects.

## Notes

The user's words on 2026-09-06, with a screenshot of Agentic-lab open: "it feels so sluggish and once we click on things it does not work, especially since I deal with a lot of files". Measured headless against that folder before any change: 2,804 rows rendered as 28,854 DOM nodes, first row at 366 ms, long tasks of 52 and 117 ms on open, 145 ms per click with a 71 ms long task. Measured on the toggle: Grid took 1,743 ms, List 738 ms, and a click on a grid card flips the layout back to list, which reads as a broken toggle. Causes found in the code: the list renders every row; the grid's `Thumb` runs one `files:read` IPC per card and loads every image full size; `files:read` returns whole text files with no cap and the viewer renders every line; the panel subscribes to the whole store so every board push re-renders the 2,800 rows; the list never refreshes on its own while agents write. F033 and F034 were proved at 60 and 156 artifacts, which is why this passed.

## Checks

- 2026-09-06 green: cd madhoobing-harness-ui && npx vitest run - 68 pass, cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npm run build, scratch toggle-check.mjs and scale-measure2.mjs against Agentic-lab: first rows 84 ms, 1527 DOM nodes, no long task, click 44 ms

## Commits

- b5a5f7f board: B014 filed - the artifacts page and its toggle at thousands of files
- f78fb37 B014: the artifacts page stays fast at thousands of files
- 03b0154 B014: the headless checks read the artifacts list, not the old cards
- 9b49eba B014: the scale measurements before and after, as evidence

## Evidence

- 2026-09-06 .factory/artifacts/B014-grid.png (local only)
- 2026-09-06 .factory/artifacts/B014-list.png (local only)
- 2026-09-06 .factory/artifacts/B014-scale-measure.txt
