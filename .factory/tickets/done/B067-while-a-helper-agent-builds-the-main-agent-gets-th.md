---
id: B067
title: While a helper agent builds, the main agent gets the list of the other free work
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

While a background job or a helper agent runs, the main agent starts the other free work without a question from the user.

## Why

On 2026-11-13 in docker-manged-agent one helper agent built for 34 minutes and the main agent waited. It started 2 more agents only after the user asked. Cause: the stop hook (`engine.mjs`, the branch that returns `waitLine` for background work) puts 'While this runs: <first ticket>' into the status line that the user sees. The agent gets no instruction, and only the first ready ticket is named. On 12 Nov only one agent ran for 69% of the agent time.

## Done when

- [ ] When the stop hook finds a running background job and `next --peek` returns ready work (the `implement` todo ticket or `alsoReady`), it pushes the agent one time for that wait: the full list of ready tickets, with the instruction to start the ones that touch other files (with a slot each) and to say in one line why each other one must wait.
- [ ] It is one push for one set of ready tickets in one wait. The same list never pushes two times. With no ready work the output is byte-identical to version 42.
- [ ] After the push, the next stop is allowed with the wait line as today.
- [ ] The Codex, Cursor and OpenCode adapters give the same decision, because the logic is in the engine.
- [ ] A test proves each line.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review
