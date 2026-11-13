---
id: F104
title: The app shows a waiting plan review with an Open button
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoobing-harness-ui/src]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The user sees in the app that a plan waits for review, and opens it with one click.

## Done when

- [ ] A project with a live `.factory/state/review.json` shows a row "Plan ready for review: <title>" with an Open button in the Needs you box of the installed-app build and of web mode
- [ ] A click on Open shows the review address in the browser panel of the app
- [ ] A `review.json` whose pid is dead shows no row
- [ ] The row goes away when the file goes away, with no manual refresh

## Notes

Contract of the file, written by `review.mjs` (B073): one JSON object `{ "url": "http://localhost:4391", "title": "...", "pages": ["/abs/path.md"], "pid": 12345 }`.

## Commits

- a322195 F104 Show a waiting plan review in Needs you with an Open button
