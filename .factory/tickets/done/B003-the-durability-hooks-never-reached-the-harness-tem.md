---
id: B003
title: the durability hooks never reached the harness template
milestone:
blocked-by: []
waiting-on:
---

## Goal

A project created today gets the durability the harness already proved it needs, without anybody
copying files between projects by hand.

## Done when

- [ ] `factory create` produces a project whose board commits itself on every Stop.
- [ ] That project reads its board, its open briefs and its last green check run back after a
      compaction.
- [ ] That project warns on a commit message that names no ticket.
- [ ] `.factory/agents/` exists in a fresh project, so `factory agent start` has a home that git
      keeps.
- [ ] The template's gitignore matches the decisions C026 recorded: the board text is tracked, and
      `state/`, `credentials.md` and images stay out.
- [ ] `factory update` carries all of it into a project that already exists.
- [ ] A test asserts a fresh project has each hook file and that its wiring is present.
- [ ] `npm test` green.

## Notes

**Measured on 2026-09-01.** `madhoob-harness/templates/basic/.claude/hooks/` ships exactly one
file, `keep-going.mjs`. A search of the whole harness for `board-commit` or `context-recovery`
returns nothing. `templates/basic/.factory/` has no `agents/` directory.

All of that work was built and verified in Agentic-lab on 2026-08-31 under its ticket C026, and it
stayed there. The CLI half came home - `bin/factory.mjs` has `ticket checks`, `agent start/done`
and the `## Commits` rewrite - so the gap is only the hooks, the git hooks and the folder. That
split is what made it invisible: the CLI looked updated.

The files to bring back, from `~/Documents/Projects/Agentic-lab/`:
- `scripts/board-commit.mjs` - Stop hook, commits `.factory/` and `./factory` and never code.
- `scripts/context-recovery.mjs` - SessionStart on `compact`, prints the board, the open briefs and
  the last recorded green check run.
- `.githooks/commit-msg` - warns when a commit message names no ticket.
- `.factory/agents/.gitkeep`.

Two things to decide rather than copy blindly:

The template's gitignore currently excludes `.factory/plans/` and `.factory/artifacts/*` wholesale.
C026 decided the opposite for Agentic-lab: track the text, exclude only `state/`, `credentials.md`
and images. Pick one and record it - a plan page and a verify report are project history, and the
whole point of C026 was that losing them costs a session.

Where the hooks live. M1 moves harness hooks to `.factory/hooks/`. These belong there too rather
than in `.claude/`, since `board-commit` is host-neutral and `context-recovery` will want an
adapter per host exactly like the stop hook. Coordinate with F001 and F005 so both tickets agree on
one layout instead of racing.

**The lesson worth keeping.** Work proved in one project is not shipped. This is the same shape as
the vendored-CLI drift already recorded in memory.md: a fix that lands in a project and not in the
harness dies at the next `factory update`, or never reaches anybody else at all.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- 94fca94 B003: the durability hooks ship with the harness
- 76dd427 B003: this repo runs the hooks it ships
- e68b278 board: B003 to in-review
- 871e669 board: B003 to in-progress
- 147b8ff B003: update frees a board its own old rules buried, and says so when it cannot
- 7736c8e B003: this repo takes its own fixed hooks and the agents .gitkeep
- 227edf3 board: B003 to in-review
- f13a8df B003: withdraw the first template's artifacts rule, and record the verification

## Checks

- 2026-09-01 green: npm test (192 pass), the first template's gitignore: update frees the verify reports
