---
id: F095
title: The size command lists the waste of a project and removes what is safe
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

One command shows the waste of a project as lists, and removes only what is safe.

## Why

An audit of 4 projects on 13 Nov found the waste around the code, not in it: tracked files that .gitignore excludes, old proof files, one-off scripts, exact copies, very large files, a template README. Nothing in the harness shows it.

## Done when

- [ ] `./factory size --waste` is read-only and prints one list per kind, each with a count and a size: tracked files that `.gitignore` excludes; proof files under `.factory/artifacts/` older than 30 days that no ticket, milestone or memory entry links to; exact duplicate tracked files; tracked files over 1,500 lines; tracked binary files over 1 MB; update backups and dead scratch; a root README that is still the harness template. It judges nothing and exits 0.
- [ ] `.factory/config` can name `waste:` commands of the project (for example knip or vulture). Their output lines join the list under 'project checks', with the same 30 second limit and failure line as `size:`.
- [ ] `./factory size --clean` removes only: old update backups, dead scratch, old unlinked proof files, and it runs `git rm --cached` on tracked files that are ignored. It prints each path. `--dry-run` prints and removes nothing. Everything else stays a list.
- [ ] `./factory report` has one line when the count is above 0: 'Waste: N files, X MB: ./factory size --waste'. `next` shows that line one time per goal.
- [ ] When a milestone is complete and the waste count is above 0, `next` proposes one clean-up ticket (title and Done-when text ready to paste). It creates nothing itself.
- [ ] No new top-level command. A test proves each line in a real git repository made by the test.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review
