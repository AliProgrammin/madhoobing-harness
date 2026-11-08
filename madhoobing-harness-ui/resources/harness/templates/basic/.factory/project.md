# Project rules

The rules of this project. `AGENTS.md` holds the harness rules and imports this file.
`factory update` replaces `AGENTS.md` and never changes this file.

Write here what only this project needs: its commands, its secrets, its own hooks, its deploy
steps.

## Checks
Write the command after each label. The slot comes from `./factory slot take`.

- Tests:
- Lint and type check:
- End-to-end run:
- Start the end-to-end stack:
- Stop the end-to-end stack:
- Slot to ports and names: for example `web = 3000 + slot * 10`, stack `<project>-slot<N>`

## Known red checks
Each check that was red before the current work: the check, why it fails, and since when.
Remove a line when its check goes green.
