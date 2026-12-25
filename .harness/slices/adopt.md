# An old project or folder moves into the harness, with its notes in order

**Status** ready - a step of the plan in project-list
**Plan** agreed - the user said start on 2026-12-25

**Outcome** The user picks an old folder. After one page with before and after, its rules, decisions and open work are in the places of the harness, and no file is lost.

## What is known

- `install.mjs` knows four cases. Only a project with the old `.factory` gets a slice that tells an agent to finish the move. A folder without a harness gets the files beside its own, and nobody reads its old notes.
- Old setups that the user has: `.planning/`, a loose `memory.md`, `.factory/`, `kanban/`, and folders with Office files and logs only.

## What the skill does

1. Read only: list each old note, rule and plan, and say if it is still true, with the proof in the code.
2. Show one page with before and after, one row for each move, and the parts that only the user can judge.
3. After the yes: make a copy, then move. Rules go to `AGENTS.md`, decisions with their reason to `docs/MEMORY.md`, what the product does to `docs/PRODUCT.md`, open tasks to slices, passwords to `.harness/local/credentials.md`.
4. Correct each link and path, set the fast check, and run the tests of the project before and after.
5. Every old file stays in `.harness/state/install-backup/`. The user deletes it, never the skill.

`old-harness.md` in the installer becomes one case of this skill, so that there is one way.

## The first folder

The user chose graphify on 2026-12-25: the graph, the folder structure and a clean-up. Its own plan page opens in that project before a file moves. Its content is private: write nothing of it in this public repository. First repair its two import steps, which stop with an error, and build the graph again.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Adopt a copy of a project with `.planning/` | Its open work is in slices, and its tests pass as before | |
| Adopt a copy of a folder with documents only | The files stay, and the rules and decisions have a place | |
| Say no on the page | Nothing in the folder changed | |
| Adopt a folder with a password in a note | It is in `credentials.md`, and Git does not see it | |

## Next

Build it after the step before it.
