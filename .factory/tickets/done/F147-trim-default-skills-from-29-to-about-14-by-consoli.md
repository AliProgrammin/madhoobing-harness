---
id: F147
title: Trim default skills from 29 to about 14 by consolidating PM skills and moving niche skills to opt-in
milestone: M29
blocked-by: [F145]
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.claude/skills/, madhoob-harness/src/02-skills-gitignore.mjs, madhoob-harness/templates/]
made: 95
---

## Goal

Reduce the default shipped skill pack from 29 skills to about 14 core skills by consolidating the 10 PM skills into 2 lean skills and moving niche skills to opt-in overlays.

## For whom and why

Developers starting new projects with the harness. Carrying 29 skills on every session bloats skill discovery and update diffs with tools most projects never invoke.

## How to try it

Terminal in the repository root:

1. List `madhoob-harness/templates/basic/.claude/skills/` and confirm there are 14 to 16 default skills, including `product-discovery` and `spec`.
2. Run `factory create` in a temp folder and run `./factory skills list` to confirm only the lean core pack installs by default.
3. Run `factory update --dry-run` on an older project copy that still has the 10 old PM skills and confirm `RETIRED` handles migration cleanly without breaking user edits.

## Done when

- [ ] The 10 PM skills (`create-prd`, `customer-journey-map`, `identify-assumptions-existing`, `identify-assumptions-new`, `job-stories`, `opportunity-solution-tree`, `prioritize-assumptions`, `prioritize-features`, `user-stories`, `value-proposition`) are consolidated into 2 clear skills: `product-discovery` and `spec`
- [ ] Niche skills (`database-migrations`, `migrate-oxlint-config`, `install-anti-slop`) are moved out of `templates/basic/.claude/skills/` into opt-in optional skills/overlay while preserving clean retirement/migration via `RETIRED` (per D034)
- [ ] Default `templates/basic/.claude/skills/` holds ~14 to 16 core skills and all `AGENTS.md`, `vendor-skills.json`, and skill tests pass with exit code 0

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 1b29b16 F146 F147 F148 F149: single-process Stop hook, lean skills pack, Architecture and release-readiness checks, OpenCode and Codex parity

## Checks

- 2026-12-05 green: cd madhoob-harness && nice node --import ./test/setup.mjs --test test/f125-lint-skills.test.mjs test/vnext-c044-f112.test.mjs test/factory-core.test.mjs test/factory-board.test.mjs
