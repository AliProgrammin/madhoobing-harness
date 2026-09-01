---
id: B002
title: init deletes an optional skill and reports that it left it alone
milestone:
blocked-by: []
waiting-on:
---

## Goal

`factory init` never deletes a file the project already had, and never reports an outcome that did
not happen.

## Done when

- [ ] `factory init` on a repository holding an optional skill leaves that skill on disk.
- [ ] A test proves it: create a repo with `.claude/skills/unslop/SKILL.md`, run init, assert the
      file still exists.
- [ ] Init's report matches the disk. Nothing is listed as "left alone" unless it is still there.
- [ ] A test asserts the report against the real file list, not against the intent.
- [ ] `npm test` green.

## Notes

**Reproduced on 2026-09-01**, running `factory init` on this repository. Init printed:

```
left alone (already present): .claude/output-styles/simple-english.md, .claude/skills/unslop/SKILL.md
```

and `git status` then showed `D .claude/skills/unslop/SKILL.md`. The file was tracked, and it was
gone. Restored with `git checkout`.

The skill is `optional: true` in the template, and the project's copy was byte-identical to the
template's. `dropUnwanted` (`madhoob-harness/bin/factory.mjs:297-308`) deletes optional skills that
no `--with` flag names. On `create` that is right - the project is empty and the skill was never
wanted. On `init` it is wrong, because the file may be the project's own and predate the harness.

Two defects, and both get fixed:

1. **The deletion.** Init merges and never overwrites - that is its whole contract, and every other
   surface honors it. This path does not.
2. **The false report.** Init said the file was left alone while deleting it. That is worse than
   the deletion, because it is the reason nobody noticed. A report that does not match the disk is
   the same class of defect as a check that passes without checking.

Fixing only the first one leaves the second free to hide the next bug. Assert the report against
the real file list.

No milestone: this is a defect in shipped behavior, not part of the multi-host work. It surfaced
during M1's first step because that step ran init on this repository.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- 899489f B002: init keeps the project's own skills, and its report matches the disk
- d13da85 B002: a file init appends to is not reported as left alone
- 5df8b6b B002: record the blind verification and triage what it found

## Checks

- 2026-09-01 green: npm test (171 pass), the original repro by hand: init on a repo holding unslop keeps the file
- 2026-09-01 green: npm test (172 pass), the AGENTS.md report checked by hand on a fresh repo
