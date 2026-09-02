# Verify B004 - a project's own skill is never overwritten or deleted

Method: read `madhoob-harness/bin/factory.mjs` (ownership helpers `readSkill`,
`installedSkills`, `projectOwnedSkills`, `staleSkills`, `dropUnwanted`, `cmdSkills`,
`cmdUpdate`, `cmdUninstall`, `cmdInit`), read `madhoob-harness/test/factory.test.mjs`
lines 1036-1150, ran `npm test`, and ran the CLI against scratch projects under the
scratchpad. `f` below is
`node /Users/alihussain/Documents/Projects/Madhoobing-harness/madhoob-harness/bin/factory.mjs`.
Own skill planted in every case: a `SKILL.md` with frontmatter `name`/`description`
only (no `harness: true`) and the body "This is the project own text."

## Done when 1 - update leaves the project's own unslop byte-identical: PASS

Scratch project `a` made with `f create`. Replaced `.claude/skills/unslop` with the own
file, and made `verify` stale so update had work to do.

```
== before
cdbc5f0c...414619  a/.claude/skills/unslop/SKILL.md
== update
updated .../scratchpad/a

  .claude/skills/verify
  AGENTS.md rewritten
  .githooks is shipped but idle - run: git init && git config core.hooksPath .githooks
  kept as yours: .claude/skills/unslop

the board and .factory/memory.md were not touched
exit=0
== after
cdbc5f0c...414619  a/.claude/skills/unslop/SKILL.md
```

Second `f update a --json`: `"updated": false`, `"skills": []`,
`"kept": [".claude/skills/unslop"]`. Same hash after. The agreement's skills region does
not list `unslop` (grep exit 1), which matches `skills list` saying `yours`.

Also checked on an `init`-ed project (`b`): `f update b` printed
`already has this harness's CLI and skills / kept as yours: .claude/skills/unslop`, hash
unchanged (`ae0aa0f6...852ef` before and after). The vendored `./factory update --json`
from inside `b` returned `"skills": null` with the note
`skills were left alone: .factory/cli.mjs has no copy of them to refresh from`, hash
unchanged.

## Done when 2 - uninstall --force leaves the file on disk: PASS

```
== uninstall (dry)
this would remove from .../scratchpad/a
  ...
  .claude/skills/simple-english
  .claude/skills/verify
  AGENTS.md
  CLAUDE.md

left alone:
  .claude/skills/unslop
== uninstall --force
removed the harness from .../scratchpad/a
  ... (same list, unslop not in it)
exit=0
== after uninstall
.claude/skills/ holds only: unslop
cdbc5f0c...414619  a/.claude/skills/unslop/SKILL.md
```

Same result from the vendored CLI (`cd b && ./factory uninstall --force`): hash
`ae0aa0f6...852ef` unchanged, `.claude/skills` holds only `unslop`.

## Done when 3 - ownership comes from the file, not the folder name: PASS

Code: `readSkill()` sets `ours: String(data.harness) === "true"` from the SKILL.md
frontmatter. `installedSkills`, `projectOwnedSkills`, `staleSkills`, `dropUnwanted`,
`cmdSkills` and `cmdUninstall` all read `ours` and nothing else. No keep-list by name.

Proof on disk: the same experiments with a required skill name, `verify`, on project `c`:

```
-- update
.../scratchpad/c already has this harness's CLI and skills
kept as yours: .claude/skills/verify
after update a63026ed...cdb97   (same as before)
-- skills list
  yours verify
-- enable verify
error: .claude/skills/verify is yours, not the harness's - it carries no harness: true stamp
exit=2
-- disable verify
error: verify is part of the working agreement and cannot be turned off
exit=2
-- uninstall dry
left alone:
  .claude/skills/verify
after uninstall a63026ed...cdb97 ; .claude/skills holds only: verify
```

`f init` on a fresh folder holding its own `verify` (`c2`): report says
`left alone (already present): .claude/skills/verify/SKILL.md`, hash unchanged, list says
`yours verify`. Same for own `unslop` at init (`b`): hash unchanged, and
`skills enable unslop` / `skills disable unslop` both refuse with code `yours` and exit 2,
hash unchanged after both.

## Done when 4 - a test covers each command with a same-named, different-content skill: PASS

`madhoob-harness/test/factory.test.mjs`, helper `ownSkill()` at line 1039 writes a
`SKILL.md` with no stamp and the body "not the harness's text". Tests:

- line 1048 `update leaves the project's own skill alone when it shares a harness name`
- line 1062 `update keeps a same-named skill with no stamp, even a required one`
- line 1073 `uninstall leaves the project's own same-named skill on disk`
- line 1086 `skills list says yours for the project's own same-named skill, and the agreement agrees`
- line 1100 `skills enable and disable refuse to touch the project's own same-named skill`
- line 1112 `init keeps the project's own same-named skill by its stamp, not by a keep-list`

Each asserts a byte-identical tree hash before and after.

## Done when 5 - npm test green: PASS

```
cd madhoob-harness && npm test
# tests 229
# pass 229
# fail 0
```

## Other findings

None of these break a Done-when line. All are edge cases beyond the ticket's literal
scope, noted for triage.

1. `init` adds template files into a project-owned skill folder. Template
   `simple-english` ships `lint.mjs` and `references/`. On a folder holding its own
   `simple-english/SKILL.md` only, `f init` walked into the folder and added them:
   ```
   + .claude/skills/simple-english/lint.mjs
   + .claude/skills/simple-english/references
   left alone (already present): .claude/skills/simple-english/SKILL.md
   ```
   The project's SKILL.md is byte-identical, and `skills list` then says `yours`, but
   the folder now holds harness files. The help text says a `yours` skill is one "no
   harness command touches". `uninstall --force` later keeps the whole folder, so the
   harness's `lint.mjs` and `references/` stay behind as orphans. Cause: `merge()` in
   `cmdInit` recurses into every directory and only skips files that exist; it does not
   stop at a skill folder that carries no stamp. `update` behaves correctly here
   (`kept as yours`, no files added).

2. `init` then `uninstall` deletes a project folder that has no SKILL.md. A folder
   `.claude/skills/unslop/` holding only `README.md`: `init` copied the harness's stamped
   `SKILL.md` into it, `skills list` then said `on unslop`, `uninstall` listed it under
   "would remove", and `--force` deleted the folder with the project's `README.md` in it.
   Ownership is read from `SKILL.md`, so a folder without one has no owner and init's
   copy makes it the harness's. Arguably not a skill by Claude Code's definition, but it
   is a project file that a harness command deleted. On a created project (no init),
   the same folder is `yours` through update and survives uninstall.

3. The vendored CLI's `skills list` omits a project-owned same-named skill. From inside
   project `b`, `./factory skills list` printed the eleven `on` skills and nothing for
   `unslop`; the harness's `f skills list --project b` printed `yours unslop`. The
   vendored `./factory skills disable unslop` says `no skill 'unslop' in the harness`
   rather than `yours`. Nothing is written in either case. Cause: without templates
   `catalogue()` is only the stamped skills on disk, so unstamped names are unknown.

4. The agreement region keeps a project-owned required skill until the next rewrite.
   On project `c` (own `verify`), `update` was a no-op and the region still listed
   `- \`verify\`` with the harness's description while `skills list` said `yours`. When a
   rewrite is forced (project `g`, stale `grill`), `verify` and its agreement section
   drop out of the region. `next` raises no stale-install warning in either state because
   the folder exists. The two states are both defensible; they just differ by whether
   something else triggered a rewrite.

5. Cosmetic: the `yours` error hint prints the shim as a long relative path when run
   from another directory
   (`../../../../../private/tmp/.../b/factory skills enable unslop`).

Every report line checked matched the disk afterwards: `kept as yours`, `left alone`,
`would remove` and `removed` lists all agreed with `find` and `shasum` after the command.

VERDICT: PASS
