# B003 blind verification, 2026-09-01

Two rounds. Each verifier received only the ticket's goal and its "Done when" list, never the plan,
the diff or the build brief.

## Round one: FAILED on requirement 6

`factory update` never touched a project's `.gitignore`. The hooks installed, the CLI reported
success, and the board-commit hook then silently committed nothing, because the board was still
ignored by rules an earlier template shipped. Plan pages and verify reports never entered history.

The worse case: a project whose gitignore excluded `.factory/` wholesale came through `update`
reporting success with nothing at all tracked under `.factory/` - not even the hooks it had just
installed - and no warning.

Nobody caught this before the verifier because a freshly created project works perfectly. The gap
only appears on a project that already existed, which is every real project.

Three further defects found in the same round:

- `update` created `.factory/agents/` with `mkdirSync` and no `.gitkeep`, so git did not keep it
  and it died on a clone.
- `board-commit.mjs` claimed in its own comment to stay clear mid-merge, but its only guard caught
  a detached HEAD. Mid-merge it staged board files, the commit failed, stderr was swallowed, and it
  exited 0 - so the staged file rode into the user's next merge commit.
- `commit-msg` grepped the whole message file, so `git commit -v` suppressed the warning whenever
  the diff contained a path with a ticket id in it.

All four fixed in commits `dc1a5a9` and `10caf95`.

## Round two: PASSED, all eight requirements

| # | Requirement | Verdict |
|---|---|---|
| 1 | A created project commits its board on every Stop | PASS - only board files; source, `state/` and images all left alone |
| 2 | It reads board, briefs and last green run back after a compaction | PASS - and silent on a normal start |
| 3 | It warns on a commit message naming no ticket | PASS - warns, never blocks |
| 4 | `.factory/agents/` exists and git keeps it | PASS - proved through a real `git clone` |
| 5 | The gitignore tracks board text, excludes state, logins and images | PASS - through `git check-ignore` in a real repo |
| 6 | `update` carries all of it into a project that already exists | PASS |
| 7 | A test asserts each hook file and its wiring | PASS |
| 8 | `npm test` green | PASS - 191 at the time of the run |

Round two probed harder than round one on requirement 6, and all of these held: the real gitignore
from an older harness version; a board buried by a rule the harness did not write, warning
identically on the first run and on the re-run where nothing needed writing; a rule buried in a
nested `.factory/.gitignore`; a rule in a `core.excludesFile` outside the repo entirely; four
consecutive runs with no duplication or drift; a CRLF gitignore; a file with no trailing newline;
a missing gitignore; a non-git directory; and invocation from a deep subdirectory. A user's own
gitignore lines survived byte for byte, and their own `settings.json` entries survived the merge.

## Fixed after round two

The earliest template shipped `.factory/artifacts/` - the directory, not its contents - before the
design mock exception forced the other form. That literal was missing from the withdrawal list, so
the oldest projects kept it and silently dropped their verify reports. It degraded safely, warning
rather than lying, but it was the harness's own rule to withdraw. Fixed with a test built from the
first gitignore this project ever shipped. 192 tests pass.

## Parked, in M000-parked-findings.md

- The vendored `./factory update` installs no hooks and says so only about skills, so a user reads
  "updated" and believes the board commits itself. Filed as B006, because it is the same false
  report class as B002.
- The board hook cannot commit its own arrival: `.githooks/`, `.gitignore` and `settings.json` are
  left for a human, and nothing says so.
- A user who writes `.factory/plans/` in exactly the harness's words has it withdrawn. Literal
  matching cannot tell their line from ours.
- Appending to a CRLF gitignore produces mixed line endings.
