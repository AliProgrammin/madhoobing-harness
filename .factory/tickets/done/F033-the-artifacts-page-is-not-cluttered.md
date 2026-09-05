---
id: F033
title: the artifacts page is not cluttered
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

The artifacts page shows a project's artifacts as a list a person can scan, grouped by the ticket they belong to, with a viewer beside it, instead of one flat grid of cards.

## Done when

- [x] A toggle in the toolbar switches between the current grid and a new two-pane layout: a list on the left, the selected artifact on the right. The choice is remembered per person. In the two-pane layout the list groups files by the ticket or milestone id in the file name (`verify-F061.md`, `F004-opencode-live.txt`), and files with no id sit under `Other`. Groups collapse and expand, newest group first.
- [x] A search field filters the list by file name as you type. The kind filters (Pages, Images, Video, Docs) stay and combine with the search.
- [x] Selecting a file shows it in the right pane without leaving the page. Pages (html) still open in the browser tab on a second action, and the lightbox is gone: images and video render in the pane.
- [x] With 60 artifacts on the board, the list renders in one frame and the page scrolls only inside the panes. Verified in the app with a seeded project.
- [x] The empty state says there are no artifacts yet and where they come from. Light and dark theme both look intentional, checked by screenshot.

## Notes

The user's words: the artifacts page gets cluttered, and they left the how to us. Today `ArtifactsPanel.tsx` renders a card grid with thumbnails and opens files in a modal lightbox. The file kinds come from `src/core/files.ts`. Reuse `.tree`, `.editor`, `.filters` and the tokens in `styles.css`. F034 puts the formats into the right pane; this ticket builds the pane and the list.

## Commits

- 2b96423 board: M7 goal and tickets F033-F036, C006 written from the user's answers
- 65f6f40 board: M7 approved, F033 F034 F036 C006 in progress
- 76de1be F033: the artifacts page lists files by ticket beside a viewer

## Checks

- 2026-09-05 green: cd madhoobing-harness-ui && npx vitest run, cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npm run build

## Evidence

- 2026-09-05 .factory/artifacts/F033-artifacts-list-dark.png (local only)
- 2026-09-05 .factory/artifacts/F033-artifacts-list-light.png (local only)
