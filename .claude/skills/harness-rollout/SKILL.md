---
name: harness-rollout
description: Roll a new harness version out to a project whose AGENTS.md or hooks update keeps as "yours". Use after a milestone that changes the template, when factory update reports a diverged agreement or a kept hook.
scope: project
learned-from: M12
menu: roll a harness version into a project that kept its own agreement or hooks
---

# Harness roll-out

`factory update` keeps an agreement or hook whose hash it does not know. Often the file is an older
harness copy with no user edits, not the user's own words.

1. Run `node madhoob-harness/bin/factory.mjs update <project> --dry-run`. Note each "kept as yours" file.
2. For each kept file, find the closest template commit:
   `git log --format=%h -- madhoob-harness/templates/basic/<file>`, then diff each version with the
   project copy. For AGENTS.md, compare only the text before `<!-- factory:skills`.
3. If a version matches with 0 lines of difference, the file has no user edits. Copy the new
   template file over it.
4. If lines differ, they are the project's own sections. Copy the new template, put those sections
   back word for word before `<!-- factory:skills`, and run `./factory skills sync` in the project.
5. When a project decision is now a harness rule, run `./factory memory supersede <id>` there.
   Keep the project's stricter limits in the new text.
6. Stage only harness paths. Leave the user's own changes unstaged. Commit, then run
   `./factory next --peek` and the stop hook once in the project.

Trap: `update` also adds a template hash to its known list only when the CLI carries it in
`PRIOR_AGREEMENT_HASHES` or `PRIOR_HOOK_HASHES`. Add the old hash there when a released version
changes a shipped file, or every unedited project reports "kept as yours".
