---
id: F088
title: The editor tracks changes: line marks, a Changes view by ticket and agent, revert per change, line history
milestone: M20
blocked-by: [F087]
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The Files editor shows what changed since the last commit, who changed it and in which ticket, and lets the user revert one change, from real git data only (mock `.factory/artifacts/design/editor-a-changes.html`).

## Done when

- [x] A line that differs from HEAD gets a colored mark in the gutter (added, changed, removed), and an unsaved edit gets its own mark. `scripts/editor-check.mjs` proves it.
- [x] The Changes view lists each file that `git status` reports as changed, with its +/- line counts from git. `scripts/editor-check.mjs` proves it.
- [x] The Changes view groups recent commits by the ticket id at the start of the commit subject, and can group by author. An uncommitted edit shows the agent as "unknown", because no data records which agent wrote it.
- [x] A diff tab shows each change as "Change N of M", inline or side by side. "Revert this change" puts the HEAD lines back in the file on disk, and leaves the other changes. `scripts/editor-check.mjs` reads the file and proves it.
- [x] A revert refuses, with a named error, when the lines on disk changed after the diff was read.
- [x] The current line shows who last changed it (git blame). Line history lists the real commits of that line from `git log -L`. `scripts/editor-check.mjs` proves it with a commit of the fixture.
- [x] The same features work in the web mode, proved by `scripts/editor-check.mjs` in its web run.

## Evidence

- 2026-11-12 .factory/artifacts/editor/editor-desktop-changes.png - real app screenshot by scripts/editor-check.mjs (local only)
- 2026-11-12 .factory/artifacts/editor/editor-desktop-peek.png - real app screenshot by scripts/editor-check.mjs (local only)
- 2026-11-12 .factory/artifacts/editor/editor-web-changes.png - real app screenshot by scripts/editor-check.mjs (local only)
- 2026-11-12 .factory/artifacts/verify-editor-f087-f088.json

## Commits

- 113a1bc F087 The Files tab is the mock A editor on CodeMirror 6
- cc7a078 F088 The editor check proves group by author and the image viewer; board
- 14a9301 F088 board: F087 and F088 are in review, with their checks
- c355493 F087 F088 Editor fix round 1: split close, text by content, git line counts, agents
- 50963ca F087 F088 Files editor fix round 2: readable side by side, no lost text, save errors, tab menu and overflow, agent bar
- 5379606 B066 F088 board: parked findings of the editor and of version 42

## Checks

- 2026-11-12 green: cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npx vitest run (32 files, 189 tests), cd madhoobing-harness-ui && node scripts/editor-check.mjs (40 checks, desktop and web), cd madhoobing-harness-ui && node scripts/e2e.mjs (25/25)
