---
id: F056
title: Artifacts panel: sort and age filter
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

You can order the artifacts panel by date, name or size, each way, and narrow it to files of an age (D130).

## Done when

- [x] A sort menu orders the list and the grid: newest, oldest, name A-Z, name Z-A, largest, smallest. Proved by test/artifacts.test.ts and seen in the web build.
- [x] Age chips (any time, today, 7 days, 30 days, older) narrow the list, and each chip shows its count. Proved by a test of the age bounds and seen in the web build.
- [x] The sort and the age stay per project after the page loads again. Seen in the web build.
- [x] Live in the installed desktop app (C033, 2026-10-25).

## Notes

- The grouped list keeps its ticket groups. The groups follow the order of their first file.
- Checks: `nice npx vitest run --poolOptions.forks.maxForks=4 --poolOptions.forks.minForks=1` 162/162, `nice npm run typecheck` exit 0.

## Parked findings

- The user's screenshot shows an artifact named `unsafe` that fails with "That path is outside the project". The likely cause is a symlink in `.factory/artifacts` that points outside the project. Not reproduced.
- Home page, projects list: the "649 tickets" text overlaps the "harness behind" badge on the Agentic-lab rows.

## Commits

- fbc23e8 F056 Artifacts panel: sort by date, name or size, and filter by age
- 04ecaff F056 board: in review
- db21aea C033 Install the Harness app with F054, F056, F057 and F058

## Checks

- 2026-10-23 green: nice npx vitest run --poolOptions.forks.maxForks=4 --poolOptions.forks.minForks=1 (madhoobing-harness-ui) 162/162, nice npm run typecheck (madhoobing-harness-ui)
- 2026-11-12 green: app vitest exit 0, 181/181 on 2026-11-12 (the suite holds this ticket's tests), each Done-when line is checked, and the feature is live in the installed app since 2026-10-25; the app was installed again on 2026-11-12
