---
id: C007
title: memory.md has an index a session reads, and entries it opens by id
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

A session reads one short index of the decisions that are true today, opens an entry by id when a ticket touches it, and the file below the index can grow without slowing any session down.

## Done when

- [x] `memory.md` has three parts: `## Index`, generated, one line per live decision as `- D012 2026-09-06 - <title>`; `## Entries`, append-only, each `### D012 - 2026-09-06 - <title>` followed by its text; and `# Try it yourself`, unchanged. The template ships that shape.
- [x] `./factory memory add "<title>" ["<text>"]` appends an entry with the next id and today's date and rebuilds the index. `./factory memory supersede <id> "<title>" ["<text>"]` adds the new entry with `Supersedes: <id>`, marks the old one `Superseded by: <new id>`, and the old line leaves the index. `./factory memory show <id>` prints one entry. `./factory memory index` rebuilds the index from the entries. `./factory memory list --json` returns the index.
- [x] The index is capped: `add` warns from 100 lines and refuses at 120 with the hint to supersede first. A refused add writes nothing.
- [x] `./factory memory migrate` turns a file in the old shape (dated bullets under `# Product Decisions`, and dated `##` sections) into entries, keeps every word, keeps `# Try it yourself`, and is a no-op on a file already in the new shape. `memory add` on an old-shape file refuses and names `migrate`. This repository's own memory.md is migrated.
- [x] The agreement says: read the index at the start of a session, open an entry with `memory show` when a ticket touches it, and write a decision with `memory add`. The context-recovery hook injects the index after a compaction, never the whole file.
- [x] The app's `Try it yourself` strip still reads its section after the migration, proved by the app's tests.
- [x] Tests for add, supersede, cap, migrate, show and the hook. `npm test` green, VERSION raised, root and the app's embedded copy updated.

## Notes

Decided with the user on 2026-09-05 and 2026-09-06 after the research in `.factory/artifacts/research-agent-memory-2026-09-05.md`: the user asked for an index at the start so the agent can navigate, and said yes to the bounded design. Today this repository's memory.md is 395 lines with 90 dated bullets; every session reads all of it. Entry ids are `D` plus three digits, allocated highest plus one, so they never collide with ticket ids. The rule that a decision is written the moment it is made stays. Skills from experience are C008.

## Evidence

- 2026-09-05 .factory/artifacts/research-agent-memory-2026-09-05.md - Hermes Agent, Claude Code, Codex, Letta and generative-agents memory designs, four options for memory.md, a skill-creation rule

## Commits

- a4a9133 board: M7 answers - icon 1, grid/list toggle, C006 rescoped to visible credentials, C007 memory research
- 9104c1e C007: research note on bounded agent memory and skill creation
- f067f76 board: C007 waits on the user's memory and skills decision
- 6437ff4 board: C007 rewritten to the agreed memory index design, C008 filed for project skills
- daf585d board: C008 project skills, blocked by C007
- d598393 C007: memory.md has an index a session reads, and entries it opens by id

## Checks

- 2026-09-06 green: cd madhoob-harness && npm test - 296 pass, cd madhoobing-harness-ui && npx vitest run - 64 pass, ./factory memory migrate on this repository - 76 entries
