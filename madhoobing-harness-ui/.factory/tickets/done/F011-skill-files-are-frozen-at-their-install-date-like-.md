---
id: F011
title: Skill files are frozen at their install date, like the CLI was
milestone: 
blocked-by: []
---

## Goal

Updating a project refreshes its installed harness skills, so skill fixes reach projects
that already exist instead of only the ones created after them.

`factory update` (F010) refreshes the vendored CLI, but the skill files under
`.claude/skills/` still freeze at install time. `factory skills enable` copies a skill only
when its directory is absent, so a project keeps whatever skill text it was born with.

Found by B004's blind verification: the plan-review handoff fix shipped in the template,
yet every existing project - Agentic-lab, marketing-resarch, this repo - still carried the
old skill text, so agents in their docks never saw the fix. Agentic-lab's skills also
predate the frontmatter stamps, which is why its own `skills list` shows nothing.

## The shape

Extend `factory update` (or add `factory skills refresh`) to rewrite installed harness
skills from the templates: only skills stamped `harness: true` or listed in the agreement's
skills region, never a skill the user added themselves. The agreement region is rewritten
through the existing machinery so text and installs stay in step. The app's lane Update
action then carries skills along with the CLI.

## Done when

- [ ] Updating a project rewrites its installed harness skills to the current template text
- [ ] A user-authored skill directory is left byte-identical
- [ ] Unstamped harness skills from old installs are recognised and refreshed, not skipped
- [ ] Agentic-lab's `./factory skills list` names its skills after an update
- [ ] The existing update tests still pass, plus one covering a stale skill file

## Notes

The one-time bridge already applied by hand: the fixed plan-review SKILL.md was copied into
the existing projects so B004's fix reaches their docks now; this ticket makes that
mechanical for every future skill change.
