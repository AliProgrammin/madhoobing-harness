---
id: F058
title: Artifacts panel finds viewable files in the whole project
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

One sentence on what has to become true.

## Done when


## Notes

## Goal

The Artifacts panel shows the files an agent made, wherever the agent saved them in the project (D132). Cause: the panel read only `.factory/artifacts/`, so igrafx-trial `videos/iProcess-30s.mp4` and `videos/iProcess-product-tour.mp4` did not show.

## Done when

- [x] A video, image, page, PDF or Office file anywhere in the project shows in the panel, also in a git-ignored folder. Proved by test/files.test.ts.
- [x] Source and text files outside `.factory/artifacts/` do not show. Everything inside `.factory/artifacts/` still shows. Proved by test/files.test.ts.
- [x] `node_modules`, `.git`, hidden folders, build output and links are not read. Proved by test/files.test.ts.
- [x] In the web build on igrafx-trial, the Video filter shows 3 videos, and `iProcess-30s.mp4` plays (currentTime 1.97 of 30 s, no error).
- [x] A new file outside `.factory` shows without a restart of the app. A png at the project root showed after 12 s in the web build (sweep every 15 s while the window is in view).
- [x] Live in the installed desktop app (C033, 2026-10-25).

## Notes

The walk takes 277 ms on igrafx-trial (6,379 files) and 27 ms on this repo. The file watcher still reads only `.factory`, so the panel also refreshes every 15 s while the window is in view.

Outside `.factory/artifacts/`, igrafx-trial now also shows 953 files from `uploads/source-content` and 14 from `docs/user-guide`. This follows D132.

## Checks

- 2026-10-24 green: nice npx vitest run (madhoobing-harness-ui) 168/168, nice npm run typecheck
- 2026-11-12 green: app vitest exit 0, 181/181 on 2026-11-12 (the suite holds this ticket's tests), each Done-when line is checked, and the feature is live in the installed app since 2026-10-25; the app was installed again on 2026-11-12

## Commits

- 823c6c1 F058 Artifacts panel finds viewable files in the whole project
- 413c586 F058 board: in review
- db21aea C033 Install the Harness app with F054, F056, F057 and F058

## Evidence

- 2026-10-24 .factory/artifacts/F058-igrafx-videos.png (local only)

## Hand-off

- 2026-10-27T16:58:40.816Z: session 7c459554-574b-46dd-9145-02b98c7fba38 hit its usage limit. The ticket is free for another session.
- The limit resets at 2026-10-30T05:00:00.000Z.
- Note: I found the cause. In igrafx-trial, the key is in `.factory/credentials.md` under the heading "Batelco iGrafx API". But nothing shows that heading to an agent when its session starts: - **A new session** gets no list of the access on file. The agent learns about the key only if it opens `credentials
- Changed files (git status): none.
