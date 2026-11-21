---
id: F114
title: Brownfield trust: ./factory scout, init --quarantine, Verify Before Trusting adopt, v59 rollout, and desktop app install
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/src/, madhoob-harness/templates/basic/.claude/skills/adopt/, madhoob-harness/templates/basic/.claude/skills/verify/, madhoob-harness/test/]
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-11-21 green: madhoob-harness npm test 736/737 (0 fail), npm run dist signing-check + 14/14 packaged checks pass, codesign --verify --deep --strict /Applications/Harness.app ok, 8 projects updated to v59

## Commits

- 5ae66c6 F114 Harness v59: ./factory scout, init --quarantine, next trust banner, upgraded adopt and verify
