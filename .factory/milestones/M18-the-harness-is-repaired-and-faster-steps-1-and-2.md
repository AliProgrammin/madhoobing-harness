---
id: M18
title: The harness is repaired and faster: steps 1 and 2
requires: []
---

## Goal

Steps 1 and 2 of the plan that the user approved on 2026-11-12 (`.factory/plans/harness-upgrade.html`): the small safe fixes of today, and a release path that cannot ship a half release. Later steps get their own milestones.

## Ships when

- [ ] The review skill uses Plannotator (F078), as harness version 31.
- [ ] A new decision can be recorded when the memory index has 120 lines: the cap is a warning, proved by a test.
- [ ] An older harness refuses to update or sync a project with a newer version, proved by a test.
- [ ] claude-in-chrome is off by default in both Claude configs of this machine.
- [ ] One release command sets the version, the hashes, the mirrors, the template lock and the app bundle. A read-only check runs in `npm test` and fails on a stale bundle, a stale mirror, a change with no new version, and a version with no note.
- [ ] The flaky test "verify run uses caffeinate" passes 20 of 20 runs.
- [ ] `nice npm test` exits 0 through the heavy queue, and a blind check of this milestone passes.
- [ ] The app is reinstalled with the new harness version and the artifact zoom, and the user's agents keep running.

## Parked findings
