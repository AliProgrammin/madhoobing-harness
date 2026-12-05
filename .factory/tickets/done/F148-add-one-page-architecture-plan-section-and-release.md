---
id: F148
title: Add one-page Architecture plan section and release-readiness skill for new projects and high-risk work
milestone: M29
blocked-by: [F147]
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.claude/skills/, madhoob-harness/templates/basic/AGENTS.md, madhoob-harness/src/10-review-diagram.mjs]
made: 95
---

## Goal

Close the two main SDLC gaps by adding a 1-page Architecture & NFR check for new projects and major work, and a 1-page `release-readiness` skill for high-risk and production deploys.

## For whom and why

Teams shipping real apps with the harness. Today the workflow jumps from product discovery and UI mocks straight to code, and stops at code verification without checking rollback, env vars, or live health.

## How to try it

Terminal in the repository root:

1. Read `madhoob-harness/templates/basic/.claude/skills/release-readiness/SKILL.md` and `madhoob-harness/templates/basic/.claude/skills/grilling/SKILL.md`.
2. Confirm the Interrogator plan guide includes the 1-page `## Architecture` block (data model, auth/tenant boundaries, API contracts, failure modes, scale/cost limits) gated to new projects and major architecture changes.
3. Run `cd madhoob-harness && nice npm test` to confirm agreement byte limits, simple-english lint, and skill drift checks pass.

## Done when

- [ ] `madhoob-harness/templates/basic/.claude/skills/grilling/SKILL.md` (and Interrogator plan guidance) includes a concise 1-page `## Architecture` template covering data model, auth/tenant boundaries, API contracts, failure modes, and scale/cost limits for new projects and major architecture changes
- [ ] New shipped skill `madhoob-harness/templates/basic/.claude/skills/release-readiness/SKILL.md` provides a 1-page production/high-risk checklist (env vars and secrets, migration rollback safety, health/smoke check, error logging)
- [ ] `AGENTS.md` stays within its byte limit and simple-english lint rules, and references `release-readiness` only for high-risk or production deploys (never adding ceremony to normal tickets)
- [ ] `cd madhoob-harness && nice npm test` passes with exit code 0

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 1b29b16 F146 F147 F148 F149: single-process Stop hook, lean skills pack, Architecture and release-readiness checks, OpenCode and Codex parity

## Checks

- 2026-12-05 green: cd madhoob-harness && nice node --import ./test/setup.mjs --test test/sdlc-gates.test.mjs test/vnext-c044-f112.test.mjs
