---
id: F096
title: Agents know what does not belong in the repo
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

Each agent knows the kinds of waste and where each thing goes. Board ids do not reach text that a user or a model reads.

## Why

The user said on 13 Nov: 'we need the agents in the harness to be aware of these'. orlan-claude holds 31,000 lines of course transcripts in the product repo. 12,530 board ids are in 2,126 product files, some in CLI help text and in tool descriptions for a model.

## Done when

- [ ] The `harness-cli` skill has a short section 'What does not belong in the repo' with the 7 kinds (content that is not product, board ids in text for users, hand copies, tool output, one-off scripts after use, files over 1,500 lines, template leftovers) and where each goes.
- [ ] The `.factory/project.md` template has a line that names the place for content that is not product. `update` does not change an existing project.md.
- [ ] `./factory verify ids` also reads string literals in tracked source files (not comments, not test names, not test folders) and reports a board id in them. A test proves a hit in a string and no hit in a comment, for JS/TS, Python and Go quoting.
- [ ] The agreement stays under its size limit. New text goes into skills.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review
