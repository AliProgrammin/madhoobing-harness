---
id: F100
title: One file holds the recipe to start and drive the app, and the map of its features
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

An agent proves a feature as a user, with a recipe that the project keeps. The recipe costs no extra hour.

## Why

From pstack (Lauren Tan, MIT license): the idea only, our own text. Agents say 'done' when the feature does not work for a user (28 corrections in the study of 12 Nov). Each checker finds out again how to start the app. Plan: .factory/plans/clean-verify-editor-plan.md, Part 2.

## Done when

- [x] `.factory/verify.md` has two parts. The recipe: start from zero, health check, drive, what counts as proof, stop and clean up. The feature map: for each user-facing feature a few lines from the user's view: how to get to it, how to use it, known traps. No implementation detail, so a blind verifier can read it.
- [x] It takes the place of the `# Try it yourself` section of `memory.md`: `create` writes the new file and no such section, the agreement and the skills point to the new file, and an existing project keeps its section until an agent moves it (`update` deletes no user text). `./factory help` names the path.
- [x] It costs no extra hour: the hint of `next` for the first end-to-end slice says to save the commands that started and drove the app into the recipe. The `harness-cli` skill has two filled examples (a web app, a CLI).
- [x] The feature map grows with the work: when a ticket whose Done-when names something a user sees moves to done and `verify.md` has no entry that names the ticket's feature, the move prints one warning with what to add. It never refuses.
- [x] The existing warning for a done move with no linked evidence now also says: for a user-facing ticket, a second agent uses the feature through the feature map before done. A warning, not a refusal.
- [x] The `verify` and `browser-qa` skills read `verify.md` first, and say that a recipe counts only after one real run from zero.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- 897dfad C038 F100 F101 F102 F103 Harness version 45: a smaller harness, the recipe and feature map, steps by kind, the new-user pass, session grading
- e204db3 F100 F102 Harness version 45: the new files of the app bundle

## Notes

Released in harness version 45 (commit 897dfad).

- `.factory/verify.md`: `## Recipe` (start from zero, health check, drive, proof, stop and clean
  up) and `## Feature map`. The marketing overlay has its own short verify.md with the text that
  was in its memory.md.
- create writes no `# Try it yourself`; update writes verify.md once when it is missing and never
  changes memory.md. `./factory help` lists `verify: .factory/verify.md`.
- The first-slice hint of next ends with: "Save the commands that started and drove it into the
  recipe of .factory/verify.md." harness-cli has a web app and a command line tool example.
- A move to done of a ticket with a "Done when" line that names an environment, when the feature
  map names neither its id nor two main words of its title, prints `featureMapMissing`. The
  evidence warning ends with the second-agent sentence. Both are warnings.
- verify and browser-qa read verify.md first and say that a recipe counts only after one real
  run from zero.
- Not changed: the app reads the "Try it yourself" section of memory.md for its Workspace panel
  (madhoobing-harness-ui/src/core/factory.ts:177-192). A new project now shows "Nothing here
  yet" there. Parked in M22; the app is outside this brief.
- Tests: test/lean.test.mjs F100 group (4 tests), failed before the code.

## Checks

- 2026-11-13 green: nice npm test (in madhoob-harness, 721 of 721), node madhoob-harness/scripts/release.mjs --check
