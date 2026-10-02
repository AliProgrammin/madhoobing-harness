---
id: B048
title: No false durability warning for a gitignore negation
milestone: M13
blocked-by: []
waiting-on:
owner: agent
---

## Goal

`factory update` and `init` warn about board durability only for paths git really ignores.

## Done when

- [ ] Test: a `.gitignore` with `/.factory/artifacts/**` then `!/.factory/artifacts/**/*.md` gives no durability warning for `.md` artifacts.
- [ ] Test: a real ignore rule for a board path still gives the warning.

## Notes

Decision D112. `git check-ignore -v` also prints negation matches, which start with `!`.
