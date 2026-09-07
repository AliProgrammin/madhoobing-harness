---
id: C010
title: The cloud harness runs the current app and the v14 harness in every runner project
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

The runner's Harness web app runs the current main branch, and every project on the runner has the v14 harness with a migrated memory index. The live sessions in tmux are not interrupted.

## Done when

- [ ] The runner checkout of madhoobing-harness is at the pushed main head, and harness-ui.service serves the rebuilt web app through https://d2s1isbdxjbrjf.cloudfront.net.
- [ ] Every project under /home/ubuntu/projects reports harness version 14, and its memory.md carries the Index.
- [ ] The tmux sessions todo, orbit and madhoobdev, and the bridge, keep their processes across the update.
- [ ] The user has a short set of steps to open the cloud Harness from any browser.

## Notes

The runner checkout was at b74770d (2026-09-04) with three edited files that match main exactly and a README behind main. Projects there run harness 10 and 11.

## Checks

- 2026-09-07 green: runner: git merge --ff-only origin/main - at 7e31bd2, runner: npm ci and npm run build:web - exit 0, runner: factory update x4 - version 14 in every project, Mac: curl https://d2s1isbdxjbrjf.cloudfront.net/favicon.png - 200 image/png

## Evidence

- 2026-09-07 .factory/artifacts/C010-runner-update.md - the update steps and their results on the runner

## Commits

- 7e31bd2 board: F038 in review, C010 in progress
