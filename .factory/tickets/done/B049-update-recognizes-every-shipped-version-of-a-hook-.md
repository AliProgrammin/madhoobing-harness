---
id: B049
title: update recognizes every shipped version of a hook and the agreement
milestone: M13
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

`factory update` replaces every hook and agreement that is an unedited copy of any version the harness ever shipped, and keeps only files a person edited.

## Done when

- [ ] A script generates the known-version hashes from the git history of each shipped hook and of the agreement (stripped of the skills region), and the CLI carries them.
- [ ] Test: a project with `verify-reminder.mjs` from `b5c34dd` gets it replaced by `update`.
- [ ] Test: a project with the `AGENTS.md` of `baea914` gets the current agreement from `update`, with its skills region rendered.
- [ ] Test: an edited hook and an edited agreement are still kept and reported.
- [ ] A test fails when a shipped file changes and the generated list was not refreshed.

## Notes

Found during C030: atlas-platform, factory-todo, marketing-research and madhoobing-harness-ui keep `b5c34dd` verify-reminder copies, atlas-platform keeps a `baea914` agreement. See the `harness-rollout` skill trap.

## Checks

- 2026-10-02 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs (537 pass)

## Commits

- a7bd402 M13 File B049
- fb9c60c B049 Update knows each shipped version of a hook and the agreement
