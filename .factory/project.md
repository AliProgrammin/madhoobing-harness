# Project rules

The rules of this project. `AGENTS.md` holds the harness rules and imports this file.
`factory update` replaces `AGENTS.md` and never changes this file.

Write here what only this project needs: its commands, its secrets, its own hooks, its deploy
steps.

## Known red checks

- `madhoobing-harness-ui/scripts/web-check.mjs`: 3 of 89 fail on HEAD 82de5be (2026-11-12): "the terminal echoes a typed command", "and its path is typed into the terminal", "no console errors anywhere" (xterm `requestMode` throws "n is not defined" / "i is not defined" in the web build).
- `madhoobing-harness-ui/scripts/handy-check.mjs`: "and agents are told to leave it alone" fails on HEAD 82de5be (2026-11-12): the AGENTS.md of a new project no longer says "do not read it" about credentials.md.
