# B002 blind verification, 2026-09-01

A separate agent received only the ticket's goal and its "Done when" list. It never saw the plan,
the diff or the build brief. It built eight scratch repositories under /tmp and tried to break the
fix rather than confirm it.

All five requirements pass.

| # | Requirement | Verdict | Proof |
|---|---|---|---|
| 1 | init leaves an existing optional skill on disk | PASS | Repo with its own `unslop/SKILL.md`, md5 unchanged after init, content intact |
| 2 | A test proves it | PASS | `factory.test.mjs:667`, with a companion at `:684` asserting the skill stays out when the repo never had it - so the fix is not a blanket install |
| 3 | The report matches the disk | PASS, with one caveat, since fixed | Automated before-and-after md5 audit over 8 repos. Hardest case: a repo owning all 13 harness skill folders survived byte-for-byte with `added: 13, skipped: 13` |
| 4 | A test asserts the report against the real file list | PASS | `factory.test.mjs:693` loops the actual `skipped` and `added` arrays against the filesystem |
| 5 | `npm test` green | PASS | 171 pass, 0 fail at the time of the run |

## The caveat, and what was done about it

Init appends a pointer to an existing `AGENTS.md` and then listed that file under "left alone
(already present)". The file survives, so requirement 3 held literally. The report still described
an outcome that did not happen, which is the defect this ticket exists to remove - and `AGENTS.md`
was the odd one out, since `settings.json` and `CLAUDE.md` were already reported honestly as files
the run changed.

Fixed in commit `d13da85`, with a test that a file init appends to never appears under "left
alone". One existing test changed with it: it had asserted the misleading report itself. Its
assertions that the project's words survive untouched are unchanged. Suite now 172 pass, 0 fail.

## Everything else the verifier found

Filed as tickets:

- **B005** - `init --with a --with b` installs only the last one and reports success, saying
  nothing about the first. `--with not-a-real-skill` also returns `status: ok`. Same class as this
  ticket: a report that does not match what happened.
- **B004**, extended - `factory skills list` and the agreement disagree about which skills a
  repository has, from the same name-based ownership test that caused this bug.

Parked in `M000-parked-findings.md`, because neither breaks this ticket's list:

- A crash mid-init leaves a half-written repository and reports nothing. Nothing pre-existing was
  destroyed, checked with md5.
- An empty `.claude/skills/<name>/` folder counts as consent to install that optional skill.

## What the verifier did not cover

`update` and `uninstall` were out of scope here and were not probed. B004 covers them.
