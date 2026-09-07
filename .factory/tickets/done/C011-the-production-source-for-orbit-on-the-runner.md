---
id: C011
title: The production source for Orbit on the runner
milestone: M8
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

The runner's Orbit clone holds the source production is built from, and its memory says which branch production deploys from.

## Done when

- [ ] The branch that holds commit 78ea914 is on GitHub and fetched on the runner.
- [ ] The runner's Orbit memory records the production branch and the deploy rule, and ticket C003 there continues from it.

## Notes

Production Orbit is built from commit 78ea914 on the local branch factory-door in the orbit-qa worktree, 50 commits never pushed. The runner clones GitHub, so its agent was right to stop C003.

## Commits

- ac5e2e5 board: M8 planned - B018, C012, F039, C011 waiting on the production branch

## Checks

- 2026-09-07 green: Mac: git push origin factory-door main - 081a466..ff310a9 and 6511aae..b5b6bec, runner: git fetch, git cat-file -t 78ea914 - commit; origin/main at b5b6bec
