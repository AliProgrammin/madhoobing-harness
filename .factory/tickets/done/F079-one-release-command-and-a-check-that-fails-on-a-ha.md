---
id: F079
title: One release command, and a check that fails on a half release
milestone: M18
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

One command does a harness release, and `npm test` fails when any part of a release is stale.

## Done when

- [ ] `node madhoob-harness/scripts/release.mjs <version> "<note>"` sets VERSION and VERSION_NOTES, writes the shipped hashes, mirrors the CLI, the hooks, the agreement and the skills into this repo (it runs the update on this repo, so the repo gets what every project gets), rewrites the template lock, sets `.factory/version`, and copies the bundle to `madhoobing-harness-ui/resources/harness`.
- [ ] `release.mjs --check` changes nothing and exits 1 on each of these, each proved by a test: a shipped file changed with VERSION unchanged, a stale CLI mirror, stale root hooks, a stale app bundle, a VERSION with no VERSION_NOTES line, a stale template lock.
- [ ] `npm test` runs the check. The pre-push hook names it.
- [ ] The three release skills (`harness-version-change`, `app-harness-bundle`, `harness-rollout`) name the command in place of the manual steps.
- [ ] The test "verify run uses caffeinate" uses a PATH stub and passes 20 of 20 runs.

## Notes

- Audit finding R6 (tests.md section on release guards, update-rollout.md M5). The audit planted 5 release mistakes, and all 5 passed the tests.
- The independent review asked for this before any other fix ships.

## Commits

- 6f165a1 C036 B060 B061 F079 board: plan approved, milestone M18, Chrome off by default
- c13ca58 B060 B061 F079 board: version 32 done, release command started
- 195efc4 F079 one release command and a check that fails on a half release; release 33 made with it; the caffeinate test uses a PATH stub
- db807be F079 board: in review

## Checks

- 2026-11-12 green: node madhoob-harness/scripts/release.mjs --check exit 0 (my run), my two planted mistakes in a clone (template change with no new version, stale app bundle): the check lists each one, ./factory verify run --heavy nice npm test exit 0, 589/589 (agent run)

## Evidence

- 2026-11-12 .factory/artifacts/verify-f079.json
