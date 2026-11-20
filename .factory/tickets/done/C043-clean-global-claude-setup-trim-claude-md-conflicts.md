---
id: C043
title: Clean global Claude setup: trim CLAUDE.md conflicts, fix block-rm-var, sync profiles
milestone: M23
blocked-by: []
waiting-on:
owner: agent
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Say what must not change
- [ ] Do it
- [ ] Run the checks that cover it

## Checks

- 2026-11-20 green: 60/60 block-rm-var.py test cases pass; json.tool ok on ~/.claude/settings.json and ~/.claude-work/settings.json; ~/.claude/CLAUDE.md trimmed to 1728B and symlinked to ~/.claude-work/CLAUDE.md
