---
id: B004
title: update and uninstall claim a project's own skill by name
milestone:
blocked-by: []
waiting-on:
---

## Goal

A skill the project wrote is the project's, whatever it is called. No harness command overwrites it
or deletes it.

## Done when

- [ ] `factory update` on a project holding its own `.claude/skills/unslop/SKILL.md`, with content
      that differs from the template's, leaves that file exactly as it is.
- [ ] `factory uninstall --force` on the same project leaves that file on disk.
- [ ] Ownership is decided by something the file carries, not by its folder name.
- [ ] A test covers each command with a same-named, different-content skill.
- [ ] `npm test` green.

## Notes

Found on 2026-09-01 while fixing B002, by the agent that fixed it. B002 stopped `init` from deleting
a project's own optional skill. The same blind spot remains in two other commands, from the same
root cause.

`staleSkills` decides a skill is ours by matching its folder name against the template catalogue, so
a project's own `unslop/` - which `init` now correctly keeps - gets rewritten from the template by
the next `factory update` if the contents differ. `cmdUninstall` removes "the skills that came from
the harness", identified the same way, so it deletes the project's folder too.

The fix is the ownership test, not another keep-list. `readSkill`
(`madhoob-harness/bin/factory.mjs:150-175`) already parses a `harness: true` stamp out of the
SKILL.md frontmatter, and `cmdUninstall` already uses that stamp for part of its sweep. A file
without the stamp was not written by the harness, whatever the folder is called. Use it
consistently in `staleSkills` and in the uninstall sweep.

Related and worth reading together: B002's notes, and the memory.md line about a report that does
not match the disk being the defect that hides the next one.

Third surface, found the same day by B002's blind verification: **`factory skills list` and the
agreement disagree.** In a repository where the project's own `unslop` was correctly kept, AGENTS.md
lists it while `./factory skills list` omits it entirely - neither on nor off - though
`factory help skills` says on means the folder is there. The same happens for a project-owned
`verify`. Two harness surfaces report different skill sets for one repository, from this same
name-based ownership test.

## Trade-off taken on 2026-09-02

The stamp is the one ownership rule now, in `update`, `init`, `uninstall`, `skills list`,
`skills enable` and `skills disable`. A harness copy that carries no stamp counts as the
project's own. It is never rewritten, and it is never silent: `update` names it under
`kept`, and `skills list` says `yours`. Every project on this machine carries the stamp, so
nothing here is frozen by the change.

## Commits

- 792e2b9 B004: a skill is ours only when its own file says so
- 302d144 board: B004 to in-review
- b6d6d94 B004: init leaves a project-owned skill folder whole

## Checks

- 2026-09-02 green: npm test (229 pass); node madhoob-harness/bin/factory.mjs skills list --project . and update . on this repository: own unslop stays on, nothing rewritten
- 2026-09-02 green: npm test (230 pass) after the init fix; update . on this repository refreshed the vendored copy
