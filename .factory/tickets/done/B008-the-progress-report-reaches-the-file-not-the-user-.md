---
id: B008
title: the progress report reaches the file, not the user's eyes
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

The bullets `factory report` writes are the bullets the user reads in the agent's reply, every time.

## Done when

- [ ] `factory report` ends its text output with one line that tells the agent to put the report in
      its reply, because the user does not see tool output. The JSON carries the same line as `hint`.
- [ ] The hint on `ticket move <id> done` says the same: report, then put it in the reply.
- [ ] The template agreement and the `harness-cli` skill say it in one sentence each.
- [ ] A test asserts the line on `report` and on the done-move hint.
- [ ] `npm test` green.

## Notes

Measured on 2026-09-03 in Agentic-lab's session: 15 `factory report` calls, 15 entries in
`.factory/progress.md`, and 1 of 137 visible replies carrying the bullets. The agreement said
"the command prints it", and the agent took the tool result as the printing. The user asked for
the feature and never saw it.

## Commits

- 31a4ce1 B008: the progress report goes into the agent's reply

## Checks

- 2026-09-03 green: npm test (243 pass); report and done-move hint carry the reply line, asserted
