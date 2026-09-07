---
id: C011
title: The production source for Orbit on the runner
milestone: M8
blocked-by: []
waiting-on: Push factory-door from ~/Documents/Projects/orbit-qa (git push origin factory-door) and say which branch production deploys from: factory-door, or main after a merge.
owner: agent
---

## Goal

The runner's Orbit clone holds the source production is built from, and its memory says which branch production deploys from.

## Done when

- [ ] The branch that holds commit 78ea914 is on GitHub and fetched on the runner.
- [ ] The runner's Orbit memory records the production branch and the deploy rule, and ticket C003 there continues from it.

## Notes

Production Orbit is built from commit 78ea914 on the local branch factory-door in the orbit-qa worktree, 50 commits never pushed. The runner clones GitHub, so its agent was right to stop C003.

