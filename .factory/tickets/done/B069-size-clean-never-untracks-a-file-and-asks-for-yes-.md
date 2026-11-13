---
id: B069
title: size --clean never untracks a file and asks for --yes; linked proofs stay
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

`size --clean` removes only what is safe to remove, and one mistaken call removes nothing.

## Why

The review of version 43 found two risky deletes. `--clean` ran `git rm --cached` on tracked files that `.gitignore` excludes, but such a file is often added on purpose with `git add -f`. And a proof file counted as linked only when a ticket named the file itself, so a link to its folder did not protect it.

## Done when

- [ ] `size --clean` never untracks a file. `size --waste` still lists the tracked ignored files, with one line that says how to untrack one file by hand and that a force-added file can be intended. A test proves it.
- [ ] A proof file is linked when a ticket, a milestone, the memory file, the memory archive or a file under `.factory/plans/` names the file or a folder above it inside `.factory/artifacts/`. `--clean` deletes only proof files that git does not track, older than 30 days and not linked. `--waste` lists a tracked old unlinked proof with the note "tracked: remove it with git if you do not need it". A test proves each case.
- [ ] `size --clean` prints a first line with the count and the size it removes and what it never removes. Without `--yes` it removes nothing. `--yes` removes. The help, the `harness-cli` skill and the clean-up ticket text of `next` say so. A test proves it.
- [ ] F099 records that byte-identical output holds for `next --peek` and the stop hook. A test proves that the stop hook output does not change with waste present.
- [ ] The project skill `harness-rollout` says that `update` makes the backup at `.factory/state/update-backup/`.
- [ ] `verify ids` does not read the harness files of a project: `.factory/cli.mjs`, `.factory/hooks/` and `factory`. A test proves it.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 44.

## Commits

- 8642c98 B069 harness version 44: size --clean never untracks a file and needs --yes, a link to a proof or its folder keeps it, verify ids skips harness files
- 047e937 B069 board: to in-review
