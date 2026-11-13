---
id: F100
title: One file holds the recipe to start and drive the app, and the map of its features
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: harness45
---

## Goal

An agent proves a feature as a user, with a recipe that the project keeps. The recipe costs no extra hour.

## Why

From pstack (Lauren Tan, MIT license): the idea only, our own text. Agents say 'done' when the feature does not work for a user (28 corrections in the study of 12 Nov). Each checker finds out again how to start the app. Plan: .factory/plans/clean-verify-editor-plan.md, Part 2.

## Done when

- [ ] `.factory/verify.md` has two parts. The recipe: start from zero, health check, drive, what counts as proof, stop and clean up. The feature map: for each user-facing feature a few lines from the user's view: how to get to it, how to use it, known traps. No implementation detail, so a blind verifier can read it.
- [ ] It takes the place of the `# Try it yourself` section of `memory.md`: `create` writes the new file and no such section, the agreement and the skills point to the new file, and an existing project keeps its section until an agent moves it (`update` deletes no user text). `./factory help` names the path.
- [ ] It costs no extra hour: the hint of `next` for the first end-to-end slice says to save the commands that started and drove the app into the recipe. The `harness-cli` skill has two filled examples (a web app, a CLI).
- [ ] The feature map grows with the work: when a ticket whose Done-when names something a user sees moves to done and `verify.md` has no entry that names the ticket's feature, the move prints one warning with what to add. It never refuses.
- [ ] The existing warning for a done move with no linked evidence now also says: for a user-facing ticket, a second agent uses the feature through the feature map before done. A warning, not a refusal.
- [ ] The `verify` and `browser-qa` skills read `verify.md` first, and say that a recipe counts only after one real run from zero.
- [ ] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
