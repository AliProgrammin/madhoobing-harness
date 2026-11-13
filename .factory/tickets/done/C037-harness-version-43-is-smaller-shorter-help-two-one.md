---
id: C037
title: Harness version 43 is smaller: shorter help, two one-time commands leave
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

Harness version 43 loads fewer tokens into a session than version 42.

## Why

Rule of the plan (D159): each harness version ships smaller. Agents ran `./factory help` 474 times in 7 days, more than any other command. `memory migrate` and `ticket renumber` did one-time moves.

## Done when

- [ ] The output of `./factory help` has at most half the bytes of version 42 and still names each command and each path. `factory help <command>` keeps the detail.
- [ ] `memory migrate` and `ticket renumber` are removed, with their tests and help. A call prints one line that says the command left in version 43.
- [ ] The agreement template is not larger than in version 42 (19,921 bytes).
- [ ] The ticket records these numbers before and after: bytes of `./factory help`, lines of `bin/factory.mjs`, bytes of the agreement, count of skills, count of files that `create` writes. If the CLI line count grew, the ticket says by how much and why.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review

## Numbers

Measured on 2026-11-13. Version 42 is commit fee1fb7. Version 43 is the release of this ticket.

| Number | Version 42 | Version 43 |
|---|---|---|
| Bytes of `./factory help` | 3,462 | 906 (26%) |
| Lines of `bin/factory.mjs` | 7,139 | 7,422 |
| Bytes of the agreement template | 19,921 | 19,921 |
| Count of skills in the template | 16 | 16 |
| Count of files that `create` writes | 90 | 90 |

The CLI grew by 283 lines. This ticket removed about 100 lines: `memory migrate` and its
converter, `ticket renumber`, and the long help overview. The other tickets of version 43 added
about 380 lines: `size --waste` and `size --clean` (F095), the update backup and the scratch
clean-up (F094), the string scan of `verify ids` (F096), the `touches:` line and its marks
(F099), and the version note and hash lines of the release.
