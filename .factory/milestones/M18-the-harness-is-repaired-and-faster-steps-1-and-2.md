---
id: M18
title: The harness is repaired and faster: steps 1 and 2
requires: []
---

## Goal

Steps 1 and 2 of the plan that the user approved on 2026-11-12 (`.factory/plans/harness-upgrade.html`): the small safe fixes of today, and a release path that cannot ship a half release. Later steps get their own milestones.

## Ships when

- [x] The review skill uses Plannotator (F078), as harness version 31.
- [x] A new decision can be recorded when the memory index has 120 lines: the cap is a warning, proved by a test.
- [x] An older harness refuses to update or sync a project with a newer version, proved by a test.
- [x] claude-in-chrome is off by default in both Claude configs of this machine.
- [x] One release command sets the version, the hashes, the mirrors, the template lock and the app bundle. A read-only check runs in `npm test` and fails on a stale bundle, a stale mirror, a change with no new version, and a version with no note.
- [x] The flaky test "verify run uses caffeinate" passes 20 of 20 runs.
- [x] `nice npm test` exits 0 through the heavy queue (589/589 at version 33), and a blind check of this milestone passes (2026-11-12: 13 of 13 lines pass).
- [x] The app is reinstalled with the new harness version and the artifact zoom, and the user's agents keep running. (2026-11-12: version 33 in /Applications/Harness.app, 14/14 packaged checks, signature valid, the same 6 herdr servers run after the restart.)

## Parked findings

- 2026-11-12 (blind check, medium) The app's own project `madhoobing-harness-ui/.factory` is on version 23 and still has `codex-lavish.mjs`, `src/core/lavish.ts` and `scripts/lavish-check.mjs`. The release check does not cover it. The plan removes this second board in step 4.
- 2026-11-12 (blind check, low) A second review writes its address to `.factory/state/browser.url`. When it ends, the file still names its port while the first review runs on 4390.
- 2026-11-12 (blind check, low) A refused command still updates `.factory/state/heartbeat/<session>`, so "Nothing is written" is not exact.
- 2026-11-12 (blind check, low) Version parsing is weak: a `.factory/version` of `abc` passes the downgrade guard, and `33.5` is read as newer.
- 2026-11-12 (blind check, low) Without Graphviz the plan-review skill says to use `visual-explainer`, with no fallback when that skill is also missing.
- 2026-11-12 (blind check, low) `.gitignore` and `.ignore` still carry `.lavish/`. `scripts/codex-lavish-global.mjs` is a no-op stub that `~/.codex/hooks.json` still runs: the user decides when to remove those entries.
- 2026-11-12 (blind check, cosmetic) `update` lists `factory` as written when its bytes did not change.
