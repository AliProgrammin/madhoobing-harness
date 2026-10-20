---
id: F003
title: Cursor CLI runs the harness
milestone: M1
blocked-by: [F001]
waiting-on:
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

An agent running under `cursor-agent` in a harness project gets pushed back into board work when it
tries to stop.

## Done when

- [ ] `.factory/hooks/cursor.mjs` reads Cursor's `stop` hook payload, calls the engine, and returns
      `followup_message`.
- [ ] `.cursor/hooks.json` ships in the template and wires `stop` to the adapter.
- [ ] The adapter's continuation budget sits below Cursor's own `loop_limit`, which defaults to 5,
      so our polite hand-back prints before Cursor's cut-off.
- [ ] A deliberate, recorded decision on what a `say` does here: Cursor has one channel, so a soft
      note costs a whole turn. Either it is worth it or it is dropped - not left to chance.
- [ ] Watched live: `cursor-agent` in a scratch project stops, the hook returns a followup, and the
      agent does the named work.
- [ ] `npm test` green.

## Notes

`cursor-agent` is already installed on this machine, and `~/.cursor/hooks.json` already registers
all 13 hook events for an unrelated tool - so read it before writing, and merge rather than
replace.

Cursor's `stop` hook receives `status` and `loop_count`, and returns `followup_message`, which the
docs describe as submitted automatically as the next user message, for loop-style flows. That is
our push, exactly.

Cursor staff confirmed in April 2026 that the CLI fires `beforeShellExecution`,
`afterShellExecution`, `afterFileEdit`, `postToolUse`, `stop` and `sessionStart`, while
`afterAgentResponse` and `afterAgentThought` still do not fire in the CLI.

Two things unverified, to settle while building: whether `preCompact` fires in the CLI, and whether
a project-level `.cursor/hooks.json` is honored or only the global file. If only the global file is
read, this ticket needs a different install path and F005 must know.

Cursor reads AGENTS.md and CLAUDE.md at the project root, so the agreement half needs nothing.
