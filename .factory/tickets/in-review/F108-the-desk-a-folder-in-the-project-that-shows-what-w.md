---
id: F108
title: The desk: a folder in the project that shows what waits on the user, and takes the answers
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/bin/factory.mjs, madhoob-harness/test/desk.test.mjs, madhoob-harness/templates/basic/.claude/skills/harness-cli/SKILL.md]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

In each project, the user sees in one folder what waits on the user, answers there or with one
command, and the agent gets the answer. No app, no notification, nothing at computer level (D191).

## Done when

- [x] `desk/` at the project root holds one `.md` file for each open item: a ticket that waits on
      the user, a question with no ticket (`factory ask`), an open plan review, and a dated
      feature that is ready to try and not seen. Git ignores the folder.
- [x] A file shows the question as its heading, then `from:`, `default:`, `tried:` and an empty
      `answer:` line (`seen:` for a ready feature, the url for a plan review).
- [x] The folder is in step after each `./factory` command that can change it, and after
      `./factory desk`. An item that is no longer open loses its file.
- [x] A text after `answer:` is the answer. `ok` takes the default. `drop` removes the question
      with no answer. An empty line changes nothing. The same works as
      `./factory desk <n> "<answer>"`.
- [x] An answer on a ticket is written into the ticket, the wait is cleared, and `next` returns
      the ticket again. An answer on a question is recorded as `ask --answer` does it.
- [x] The next `./factory` command of an agent prints each new answer one time, with the item and
      the words of the user, and tells the agent to act on it.
- [x] `./factory desk` lists the items with numbers. `./factory desk --line` prints one short
      line for a status line: the count that waits, the count with no default, the count ready.
      It prints nothing when the desk is empty. `--json` works for both.
- [x] A ticket in review counts only in a project with review gates on.
- [x] `AGENTS.md` of the template does not grow (limit 17,500 bytes). The `harness-cli` skill and
      `./factory help desk` explain the desk.
- [ ] Tests in `madhoob-harness/test/desk.test.mjs` prove each line above. The harness suite
      passes.

## Checks

- 2026-11-15 green: nice npm test (repo root, 813 of 813), node madhoob-harness/scripts/release.mjs --check

## Commits

- 4e1e685 F108 board: the desk ticket, D191
- c66a495 F108 Add the desk: one file for each item that waits on the user, and the answers it takes
- e970568 F108 Fix the desk: route each answer to its session, mask secrets, adopt renamed and lost files, read a bad state as no state
- 6f98845 F108 Harness version 52: the desk, and two shorter rules on leaving and on agents
