---
id: F014
title: factory doctor - own the processes a project starts
milestone: 
blocked-by: []
---

## Goal

A session can see and stop the processes earlier sessions left, before they eat its runs.

Evidence: six stale workers from earlier sessions consumed queue jobs and made a correct fix
look broken through five live model runs (~$1.70 wasted); orphan dev servers on 3000/3100 had
to be hunted twice.

## The shape

`factory doctor`: list processes whose cwd or command lines sit in this project, say which
look stale, and `factory doctor --kill` ends them. Add one line to the Test-your-work section:
before you trust a run, confirm you are the only consumer.

## Done when

- [ ] factory doctor lists this project's processes with age and command
- [ ] --kill ends them and reports what it ended
- [ ] the agreement names the rule in Test your work
- [ ] tests cover list and kill on a scratch process

## Notes

From the transcript analysis, 2026-08-15.
