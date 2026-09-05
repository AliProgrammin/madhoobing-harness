---
id: F001
title: the stop decision is one engine that no host owns
milestone: M1
blocked-by: []
waiting-on:
---

## Goal

The nine branches that decide whether a turn may end live in one file that names no host, and
Claude Code becomes the first adapter rather than the only implementation.

## Done when

- [ ] `.factory/hooks/engine.mjs` exists and holds every branch. It reads
      `{ inContinuation, isSubagent, sessionId, cwd, tookWork, backgroundBusy, maxContinuations }`
      and returns `{kind:"allow"}`, `{kind:"say", key, text}` or `{kind:"push", reason}`.
- [ ] The engine's own words name no host. The background note says "background tasks" and
      "the runtime's wait or result tool", not "Claude reports".
- [ ] `grep -iE "claude|hookSpecificOutput|CLAUDE_PROJECT_DIR" .factory/hooks/engine.mjs` finds
      nothing outside the block-reason text that cites AGENTS.md.
- [ ] `.factory/hooks/claude.mjs` is the Claude Code adapter: it reads the Stop payload, calls the
      engine, and writes `hookSpecificOutput.additionalContext` for a say and
      `{"decision":"block","reason":...}` for a push.
- [ ] `MAX_CONTINUATIONS` is a value the adapter passes in, not a constant in the engine. Claude's
      stays 6, because Claude Code force-overrides a Stop hook after 8.
- [ ] The transcript scan that answers `tookWork` sits in the Claude adapter, not the engine.
- [ ] `.claude/settings.json` in the template points at `.factory/hooks/claude.mjs`, and
      `.claude/hooks/keep-going.mjs` is gone from the template.
- [ ] Every existing hook test passes with no change to its assertions. Behavior is identical.
- [ ] `npm test` green.

## Notes

The file to split is `madhoob-harness/templates/basic/.claude/hooks/keep-going.mjs`, 283 lines,
byte-identical to the copy in every project.

Host-specific reads to move into the adapter, with their current lines: `input.stop_hook_active`
(:58), `input.agent_id` (:63), the transcript scan (:71-102), `input.cwd` (:114),
`input.session_id` (:126), `input.background_tasks` (:187). The transcript scan is the one that
really binds this file to Claude Code - it parses Claude's JSONL and looks for a tool_use block
whose command matches `factory next` or `ticket move`.

Everything else the hook reads is project state and stays in the engine: the board folders, the
`hook-pause` file, the per-session state files, and the `next --json --peek` call.

The safety net is the existing test suite. About 30 cases drive the hook through the helper at
`madhoob-harness/test/factory.test.mjs:972-981` and assert both output shapes. This ticket is a
refactor: if any of those assertions has to change, the refactor changed behavior and is wrong.

## Commits

- ff2833e Stop the hook livelocking on work a subagent is already building
- 1db76db The harness runs its own board, and M1 is filed
- d2c9d8f board: F001 waits on the user's choice of goal
- 3bfc718 board: the work-loop repair goal - C005 filed, B001 and F001 criteria updated, C001 and B011 re-ordered
- 722db80 F001: the stop decision is one engine that no host owns

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test
