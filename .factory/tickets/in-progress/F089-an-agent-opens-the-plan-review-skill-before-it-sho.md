---
id: F089
title: An agent opens the plan-review skill before it shows a plan, and asks for approval only on the open page
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

An agent shows a plan through the `plan-review` skill, and asks for approval only on the open page.

## Why

On 2026-11-12 an agent in docker-manged-agent, on harness version 39, read no skill. It asked
"Do you approve this plan?" in the chat, and offered the page as an option. Then it ran
`plannotator annotate` directly: four board files joined into one page, on a random address.
The agreement named that raw command, so the agent used it.

## Done when

- [ ] The agreement says: open `grill` first, open `plan-review` and show the page, get the approval on that page, and do not ask for approval in the chat before the page is open. A test proves each line.
- [ ] The agreement names no raw `plannotator annotate` command. A test proves it.
- [ ] The skills list in the agreement says: open a skill before its work starts.
- [ ] Under Claude Code, a direct `plannotator annotate` is refused with the skill command in the reason, when the project has the skill. `plannotator --version`, `plannotator update` and the skill command pass. A test proves it.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 40.

## Notes

The refusal is in the existing command guard (`cloud-guard.mjs`), so no new hook (D134). It works
in Claude Code only. Codex, Cursor and OpenCode get the agreement text only.

## Commits
