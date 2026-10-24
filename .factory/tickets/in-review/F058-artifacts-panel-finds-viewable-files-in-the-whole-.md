---
id: F058
title: Artifacts panel finds viewable files in the whole project
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Notes

## Goal

The Artifacts panel shows the files an agent made, wherever the agent saved them in the project (D132). Cause: the panel read only `.factory/artifacts/`, so igrafx-trial `videos/iProcess-30s.mp4` and `videos/iProcess-product-tour.mp4` did not show.

## Done when

- [x] A video, image, page, PDF or Office file anywhere in the project shows in the panel, also in a git-ignored folder. Proved by test/files.test.ts.
- [x] Source and text files outside `.factory/artifacts/` do not show. Everything inside `.factory/artifacts/` still shows. Proved by test/files.test.ts.
- [x] `node_modules`, `.git`, hidden folders, build output and links are not read. Proved by test/files.test.ts.
- [x] In the web build on igrafx-trial, the Video filter shows 3 videos, and `iProcess-30s.mp4` plays (currentTime 1.97 of 30 s, no error).
- [x] A new file outside `.factory` shows without a restart of the app. A png at the project root showed after 12 s in the web build (sweep every 15 s while the window is in view).
- [ ] Live in the installed desktop app. Not live yet: needs an app build and install.

## Notes

The walk takes 277 ms on igrafx-trial (6,379 files) and 27 ms on this repo. The file watcher still reads only `.factory`, so the panel also refreshes every 15 s while the window is in view.

Outside `.factory/artifacts/`, igrafx-trial now also shows 953 files from `uploads/source-content` and 14 from `docs/user-guide`. This follows D132.

## Checks

- 2026-10-24 green: nice npx vitest run (madhoobing-harness-ui) 168/168, nice npm run typecheck

## Commits

- 823c6c1 F058 Artifacts panel finds viewable files in the whole project

## Evidence

- 2026-10-24 .factory/artifacts/F058-igrafx-videos.png (local only)
