---
id: F015
title: cloud mode: the harness runs unattended on a machine and routes its questions out
milestone: M4
blocked-by: []
waiting-on:
owner: agent
---

## Goal

One switch turns the harness from a keyboard tool into a machine worker: questions and reports
go out through a channel a bridge can read, dangerous commands are refused by a hook, and
nothing else about the harness changes.

## Done when

- [ ] `.factory/config` holds `mode: cloud` or `mode: local`; missing means local. `factory init`
      and `factory create` write `mode: local`. `factory help` names the file and the modes.
- [ ] In cloud mode, `factory ticket wait <id> "<what>" [--to requester|admin]` also appends one
      JSON line to `.factory/state/outbox.jsonl`: `{ kind: "question", to, ticket, text, at }`.
      `--to` defaults to `admin` for text that mentions access, credentials, permission, token,
      environment or deploy, else `requester`. In local mode nothing is appended.
- [ ] In cloud mode, `factory report` also appends `{ kind: "report", ticket, asked, bullets, at }`
      to the outbox, and `ticket move <id> done` and `in-review` append `{ kind: "status", ... }`.
- [ ] A PreToolUse hook on `AskUserQuestion`, shipped in the template and registered in
      `.claude/settings.json`, does nothing in local mode. In cloud mode it denies the tool with a
      reason that tells the agent to record the question with `factory ticket wait --to requester`
      and continue, and it appends the question text to the outbox itself so nothing is lost.
- [ ] A PreToolUse hook on `Bash`, shipped and registered, does nothing in local mode. In cloud
      mode it denies `git push --force`, `git push` to `main` or `master`, `rm -rf` outside the
      project, `DROP TABLE`, `DROP DATABASE`, `TRUNCATE`, `terraform destroy`, `sst remove`, and
      any command naming a stage called prod or production, and writes the attempt to the outbox
      as `{ kind: "refused", command, at }`.
- [ ] The Stop hook, the board-commit hook and the verify reminder behave the same in both modes.
- [ ] The agreement gains one short paragraph: in cloud mode the user is not at a keyboard, every
      question goes through `ticket wait`, the report goes out through the same channel, and
      deploy to a project's staging is allowed when `.factory/config` names it under
      `deploy: staging`. The `harness-cli` skill documents the config and the outbox.
- [ ] `factory update` refreshes the hooks and settings in existing projects; the prior agreement
      hash is listed; VERSION and the lock move.
- [ ] Tests cover: both modes for each hook, the outbox lines for wait, report and status, the
      `--to` default, and a refused command. `npm test` green.

## Notes

The plan: `.lavish/software-factory-plan.html`, decisions in `.factory/memory.md` on 2026-09-03.
The bridge (F016) reads the outbox and posts to Orbit; it never reads the transcript. Hooks live
in `templates/basic/.claude/hooks/` and `templates/basic/.factory/hooks/`; `mergeSettings` in
`bin/factory.mjs` registers them; `HOOK_DIRS` and `SHIPPED_HOOKS` list them; `PRIOR_HOOK_HASHES`
is for changed hooks. Claude Code's PreToolUse contract: stdin JSON with `tool_name` and
`tool_input`; to deny, print `{"hookSpecificOutput":{"hookEventName":"PreToolUse",
"permissionDecision":"deny","permissionDecisionReason":"..."}}` and exit 0. Check the current
docs at https://code.claude.com/docs/en/hooks before relying on that shape.

## Commits

- 2af47a0 F015: cloud mode - the config, the outbox, and two PreToolUse hooks
- 288117a F015: this repository and the app carry cloud mode

## Checks

- 2026-09-03 green: npm test (262 pass) on main after the merge; update . refreshed the agreement, two new hooks and settings here; app re-embedded
