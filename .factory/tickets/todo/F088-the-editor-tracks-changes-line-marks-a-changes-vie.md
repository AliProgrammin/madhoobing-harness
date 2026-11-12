---
id: F088
title: The editor tracks changes: line marks, a Changes view by ticket and agent, revert per change, line history
milestone: M20
blocked-by: [F087]
waiting-on:
owner: agent
---

## Goal

The Files editor shows what changed since the last commit, who changed it and in which ticket, and lets the user revert one change, from real git data only (mock `.factory/artifacts/design/editor-a-changes.html`).

## Done when

- [ ] A line that differs from HEAD gets a colored mark in the gutter (added, changed, removed), and an unsaved edit gets its own mark. `scripts/editor-check.mjs` proves it.
- [ ] The Changes view lists each file that `git status` reports as changed, with its +/- line counts from git. `scripts/editor-check.mjs` proves it.
- [ ] The Changes view groups recent commits by the ticket id at the start of the commit subject, and can group by author. An uncommitted edit shows the agent as "unknown", because no data records which agent wrote it.
- [ ] A diff tab shows each change as "Change N of M", inline or side by side. "Revert this change" puts the HEAD lines back in the file on disk, and leaves the other changes. `scripts/editor-check.mjs` reads the file and proves it.
- [ ] A revert refuses, with a named error, when the lines on disk changed after the diff was read.
- [ ] The current line shows who last changed it (git blame). Line history lists the real commits of that line from `git log -L`. `scripts/editor-check.mjs` proves it with a commit of the fixture.
- [ ] The same features work in the web mode, proved by `scripts/editor-check.mjs` in its web run.
