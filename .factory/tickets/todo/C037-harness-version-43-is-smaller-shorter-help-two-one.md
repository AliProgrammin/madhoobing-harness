---
id: C037
title: Harness version 43 is smaller: shorter help, two one-time commands leave
milestone: M22
blocked-by: []
waiting-on:
owner: agent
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
