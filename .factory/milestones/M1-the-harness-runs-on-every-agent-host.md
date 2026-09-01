---
id: M1
title: the harness runs on every agent host
---

## Goal

A project created by this harness keeps its agent working on Claude Code, OpenAI Codex, Cursor CLI
and OpenCode, from one set of decision rules that no host owns.

## Ships when

- [ ] One engine holds the stop decision. It reads a normalized input, returns a normalized
      decision, and names no host.
- [ ] Four adapters map that decision onto their host's payload and output shape. Each is thin
      enough to read in one screen.
- [ ] A real agent on each host gets pushed back into work, watched live, not inferred from code.
- [ ] A project built from the old template receives all of it through `factory update`, and
      `factory uninstall --force` removes all of it.
- [ ] `npm test` is green, with engine tests that pass no host payload at all.

## Notes

**Why now.** Research on 2026-09-01 established that Codex implemented Claude Code's Stop hook
contract exactly - `{"decision":"block","reason":"..."}`, verified live on this machine. Cursor CLI
returns a `followup_message` from its `stop` hook and ships a loop cap. OpenCode has no stop hook,
but a plugin on `session.idle` can inject the next turn. So the enforcement half of the harness is
portable to three more hosts today.

**The order matters.** F001 comes first because B001 - the blind spot found on 2026-09-01 - lives
in the decision logic. Fixed once in the engine, every host inherits the fix. Ported first, it gets
copied four times.

**MCP is not the answer.** It is reactive by normative rule: a server answers the model and never
drives it. A model can decline to call a tool. It cannot decline a Stop hook.

Proof rounds: 0
