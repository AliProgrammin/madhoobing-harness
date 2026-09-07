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

