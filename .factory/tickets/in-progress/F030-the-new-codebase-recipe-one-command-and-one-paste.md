---
id: F030
title: The new codebase recipe: one command and one paste
milestone: M6
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Adding a codebase is one command and one paste. A script on the runner does everything F029 did
by hand, and the docs describe the AIPick flow for a person.

## Done when

- [ ] `factory-codebase add <name> <repo-url> "<describe>"` on the runner clones the repository, installs the harness in cloud mode, starts the session, adds the Harness app tab, adds the codebase to the bridge config, restarts the bridge, and prints the one deploy key to paste into GitHub.
- [ ] The script is proved on a third, throwaway repository, and the run's output is in the evidence.
- [ ] `factory-bridge/README.md` describes the AIPick flow from the person's side: file, routed, questions, review, ship, overrule. `.factory/memory.md` has the Try-it-yourself lines.
- [ ] The `unslop` pass ran on the README section.

## Notes

## Commits

- 6a922eb M6: AIPick milestone and tickets F026-F030, plan approved
