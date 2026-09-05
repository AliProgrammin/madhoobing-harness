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

- 2026-09-05: `factory-bridge/factory-codebase` written and installed at `/usr/local/bin/factory-codebase` on the runner. Proved on `AliProgrammin/factory-scratch`: add stops at the clone before the key is on GitHub; add clones, installs the harness (cloud mode, exclude list, `AGENTS.md`, `CLAUDE.md` and `.gitignore` excluded when init created them), starts session `scratch` with a `shell` window and answers the folder-trust prompt, adds the tab "scratch session", adds the config entry, restarts the bridge (start line with three codebases, no error in one cycle); a second add changes nothing; remove closes the tab, stops the session, removes the entry, restarts the bridge (start line back to todo and orbit). The scratch clone, key and ssh alias were then removed from the runner and the deploy key from GitHub.
- Open: `gh repo delete AliProgrammin/factory-scratch --yes` failed: the gh token lacks the `delete_repo` scope. The repository is empty (one README) and has no deploy key. The user runs `gh auth refresh -h github.com -s delete_repo` and then the delete, or deletes it on GitHub.

## Commits

- 6a922eb M6: AIPick milestone and tickets F026-F030, plan approved
- 91faeb2 board: F030 in progress with the recipe agent
- ead5a4b F030: factory-codebase adds a codebase in one command, README has the person's flow

## Evidence

- 2026-09-05 .factory/artifacts/F030-recipe-proof.txt - factory-codebase add and remove on a throwaway repository: key, clone, harness, session, tab, bridge config, clean restarts

## Checks

- 2026-09-05 green: shellcheck -S warning factory-bridge/factory-codebase (clean), runner: factory-codebase add scratch https://github.com/AliProgrammin/factory-scratch.git "..." --no-wait, twice (exit 0, second run changes nothing), runner: factory-codebase remove scratch (exit 0, bridge start line back to todo, orbit), node --test 'factory-bridge/test/*.test.mjs' (24 pass)
