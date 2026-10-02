---
id: B048
title: No false durability warning for a gitignore negation
milestone: M13
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

`factory update` and `init` warn about board durability only for paths git really ignores.

## Done when

- [ ] Test: a `.gitignore` with `/.factory/artifacts/**` then `!/.factory/artifacts/**/*.md` gives no durability warning for `.md` artifacts.
- [ ] Test: a real ignore rule for a board path still gives the warning.

## Notes

Decision D112. `git check-ignore -v` also prints negation matches, which start with `!`.

## Checks

- 2026-10-02 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs (533 pass), factory update ../Agentic-lab --dry-run (no NOT durable line)

## Commits

- 8fc8ae2 B048 A gitignore negation is not a durability block
