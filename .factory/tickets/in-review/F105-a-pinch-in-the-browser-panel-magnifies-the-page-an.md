---
id: F105
title: A pinch in the browser panel magnifies the page and keeps the zoom level
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoobing-harness-ui/src, madhoobing-harness-ui/scripts]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A trackpad pinch over a page in the browser panel magnifies the spot under the fingers, and the zoom percent stays.

## Done when

- [x] A pinch out over the page makes its visual scale larger than 1.2, and the zoom level stays 100%, proved by `scripts/browser-zoom-check.mjs`
- [x] Cmd + wheel, Ctrl + wheel, the keys and the buttons still change the zoom level in steps
- [ ] The user tries a pinch in the installed app

## Notes

The Artifacts view still zooms in steps on a pinch.

## Checks

- 2026-11-13 green: nice npm run typecheck (in madhoobing-harness-ui), nice node scripts/browser-zoom-check.mjs (36 of 36)

## Commits

- 8da8a27 F105 A pinch in the browser panel magnifies the page and keeps the zoom level
