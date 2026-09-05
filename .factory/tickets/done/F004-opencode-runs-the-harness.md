---
id: F004
title: OpenCode runs the harness
milestone: M1
blocked-by: [F001]
waiting-on:
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

An agent running under OpenCode in a harness project gets pushed back into board work when it goes
idle.

## Done when

- [x] An OpenCode plugin listens on `session.idle`, calls the engine, and injects the next turn
      with `client.session.prompt()`.
- [x] The plugin ships in the template at OpenCode's real plugin path, verified against a running
      install rather than assumed.
- [x] The engine's continuation budget is enforced here, because OpenCode has no host-side cap.
      A test proves the loop stops after the budget.
- [x] Watched live: `opencode` in a scratch project goes idle, the plugin injects, and the agent
      does the named work.
- [x] `npm test` green.

## Notes

OpenCode is already installed here, v1.18.25, and `~/.config/opencode/` already holds
`opencode.json` with a plugin registered and `@opencode-ai/plugin` in node_modules. Read that file
before writing; merge rather than replace.

There is no stop hook. The pattern is `session.idle` plus `client.session.prompt()`, and it is
proven - three public auto-continue plugins do exactly this. The difference from a Stop hook
matters and should be written down: this re-enters as a **new turn**, not a blocked stop, so the
agent starts fresh rather than continuing.

Two open upstream issues to know about:
- Plugin handlers on `session.idle` are not awaited, so slow work in the handler can be cut off.
- There is a request for a proper `session.stopping` hook. If it lands, revisit this adapter.

**The budget becomes load-bearing here.** Claude Code force-overrides after 8, Cursor caps at 5,
Codex has the open loop bug. OpenCode has nothing. Our engine budget is the only thing between a
working loop and an agent that never hands control back. Test it deliberately.

One thing worth taking while the file is open: OpenCode has the best compaction story of the field,
`session.compacted` plus an experimental hook that can replace the compaction prompt itself. Note
it for a later ticket rather than growing this one.

OpenCode reads AGENTS.md, and falls back to CLAUDE.md, so the agreement half needs nothing.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- 319e6e3 board: progress, B011 to done, F004 to in-progress
- 0cf1233 F004: OpenCode runs the harness
- 21955de F004: done-when lines checked

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test, cd madhoobing-harness-ui && npx vitest run

## Evidence

- 2026-09-05 .factory/artifacts/F004-opencode-live.txt - OpenCode 1.18.27 live: idle, push, the agent did F001, board moved, stop allowed
