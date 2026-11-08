# Project rules

The rules of this project. `AGENTS.md` holds the harness rules and imports this file.
`factory update` replaces `AGENTS.md` and never changes this file.

Write here what only this project needs: its commands, its secrets, its own hooks, its deploy
steps.

## Checks
The command for each check of this project, and the command that starts the end-to-end stack.
Also the rule that turns a slot from `./factory slot take` into ports and names, for example
`web = 3000 + slot * 10`.

## Known red checks
Each check that was red before the current work: the check, why it fails, and since when.
Remove a line when its check goes green.
