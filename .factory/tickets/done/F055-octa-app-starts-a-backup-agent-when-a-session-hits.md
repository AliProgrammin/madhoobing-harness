---
id: F055
title: Octa app starts a backup agent when a session hits its limit
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

When an agent session in a project hits its usage limit, the Octa app puts a backup agent on the work at once, so the user does not have to. Phase 2 of .factory/plans/F053-usage-limit-handoff.html (decisions D126, D128). Keep it simple.

## Done when

- [ ] A project has an ordered "Backup agents" list in the app. Each entry is an agent (Claude Code, Codex, OpenCode) and an optional account folder (for example CLAUDE_CONFIG_DIR=~/.claude-personal). The default list is empty. The list is saved per project.
- [ ] When a ticket is freed by a limit (F053 writes .factory/state/limited/<session> and a Hand-off note), the app nudges an idle agent pane of the project with "continue", or, when none is idle, starts the first backup agent from the list in a new pane with its account folder and the prompt "continue". Proved by a test with a fake herdr.
- [ ] A backup entry whose last start also hit a limit is skipped until its reset time. When every entry is limited, the app starts nothing and the ticket shows "waiting for limit reset, <time>".
- [ ] The board card of a ticket freed by a limit shows a "limit" badge until another session takes it.
- [ ] npm run typecheck and npm test pass in madhoobing-harness-ui; a browser-qa screenshot shows the settings list and the badge.

## Commits

- 4766cfe board: memory, F053 new, F055 to todo
- 837ffdf board: memory, F055 new, F053 to in-review
- 5cf9a6f F055 The app puts a backup agent on work freed by a usage limit
- 9486c81 board: C032 new, F055 to in-review

## Checks

- 2026-10-20 green: nice npm run typecheck (madhoobing-harness-ui) - exit 0, nice npx vitest run (madhoobing-harness-ui) - 158/158 pass

## Evidence

- 2026-10-20 .factory/artifacts/F055-backup-agents.png - web build: backup-agents (local only)
- 2026-10-20 .factory/artifacts/F055-limit-badge.png - web build: limit-badge (local only)
- 2026-10-20 .factory/artifacts/F055-limit-badge-taken.png - web build: limit-badge-taken (local only)
