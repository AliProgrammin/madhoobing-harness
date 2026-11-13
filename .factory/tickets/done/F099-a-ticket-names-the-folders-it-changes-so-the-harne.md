---
id: F099
title: A ticket names the folders it changes, so the harness says which tickets can run side by side
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The harness itself says which ready tickets are free of the running work. The agent does not have to guess.

## Why

On 2026-11-13 the user approved this as an addition to the fix for the idle main agent ("perfect lets build this as well"). The harness does not know which files a ticket touches, so the agent must judge, and it can be too careful. On 12 Nov only one agent ran for 69% of the agent time.

## Done when

- [ ] A ticket can carry `touches:` in its frontmatter: a list of folders or files, relative to the project root. `ticket new` accepts `--touches a/,b/c.ts`, and one command sets it on an existing ticket. A path that leaves the project root is an error with a named reason. A path that does not exist yet is accepted.
- [ ] Two tickets overlap when one path is equal to, or inside, a path of the other. A ticket with no `touches:` is "unknown": it never counts as free, and it never counts as a conflict.
- [ ] `next` marks each ticket in `alsoReady` as `free` (no overlap with each in-progress and in-review ticket that has `touches:`, and with the ticket it hands out), `overlaps <ids>`, or `unknown`. Free tickets come first. The text output says it in plain words.
- [ ] The one-time push of the stop hook (B067) uses the same marks: it names the free tickets as "start these now", the overlaps with the ticket they wait for, and the unknown ones as "you judge".
- [ ] The `grill` skill says to give each new ticket its `touches:` line. The `parallel-agents` skill says that `free` is about files only: a shared deploy, a shared database migration or a shared port is still the agent's judgement.
- [ ] A project with no `touches:` on any ticket gets byte-identical output from `next` and from the stop hook as before this ticket. A test proves it.
- [ ] Nothing refuses work: an agent can start a ticket that overlaps. A test proves each line above.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- 336040a F099 board: a ticket names the folders it changes
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review

## Note on byte-identical output

Recorded on 2026-11-13 (B069). For a project with no `touches:` line, byte-identical output holds
for `next --peek` and for the stop hook. A test in `test/sessions.test.mjs` compares both with
version 42. A plain `next` in a git project with waste adds one Waste line, one time for each
goal (F095). A test in `test/clean.test.mjs` proves that the stop hook and `next --peek` give the
same output with waste present.
