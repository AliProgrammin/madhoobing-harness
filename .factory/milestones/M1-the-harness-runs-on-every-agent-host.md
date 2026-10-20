---
id: M1
title: the harness runs on every agent host
---

## Goal

A project created by this harness keeps its agent working on Claude Code, OpenAI Codex, Cursor CLI
and OpenCode, from one set of decision rules that no host owns.

## Ships when

- [x] One engine holds the stop decision. It reads a normalized input, returns a normalized
      decision, and names no host.
- [x] Four adapters map that decision onto their host's payload and output shape. Each is thin
      enough to read in one screen.
- [x] A real agent on each host gets pushed back into work, watched live, not inferred from code.
- [x] A project built from the old template receives all of it through `factory update`, and
      `factory uninstall --force` removes all of it.
- [x] `npm test` is green, with engine tests that pass no host payload at all.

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

## Evidence

- 2026-09-05 .factory/artifacts/verify-M1-loop-repair.md - Blind verification of the loop repair, 2026-09-05: every Done-when holds, two live-watch lines partial, ten findings
- 2026-10-20 .factory/artifacts/verify-M1-hosts.md - Blind verification 2026-10-20: all five Ships-when lines pass; live push watched on Claude Code, Codex, Cursor and OpenCode

## Parked findings

From the blind verification on 2026-10-20 (`.factory/artifacts/verify-M1-hosts.md`). The receipt defect became B054.

- Cursor CLI print mode (`-p`) runs no stop hook, so a headless Cursor run gets no keep-going. Only interactive Cursor sessions are pushed.
- The Cursor agent added a `Co-authored-by: Cursor` trailer to its commits, which the agreement forbids. No git hook refuses it. Candidate: a commit-msg hook in `.githooks/` that refuses co-author trailers.
- When `CLAUDE_CODE_SESSION_ID` is in the environment, the CLI uses it in place of `CURSOR_CONVERSATION_ID`. Seen only when Cursor ran inside Claude Code.
- `/opt/homebrew/bin/codex` 0.138.0 cannot run models on this account ("requires a newer version of Codex"); `~/.local/bin/codex` 0.163.0 works. Machine setup, not the harness.

From the blind verification on 2026-09-05 (`.factory/artifacts/verify-M1-loop-repair.md`). Finding 1, the pause escape, became B012.

- Codex's workspace-write sandbox refuses writes under `.git`, so every commit in `codex exec` failed and the agent moved tickets to done uncommitted or put them on `ticket wait`. The board-commit hook is Claude Code wiring only: on Codex and OpenCode nothing commits the board. Candidate ticket: a board-commit path for the other hosts, and a note on the Codex sandbox setting.
- OpenCode sets no session variable, so under OpenCode `ticket move` records no `session:` and `next --session` hands the ticket out anyway. The held-elsewhere protection depends on `FACTORY_SESSION`, `CODEX_SESSION_ID` or `CLAUDE_CODE_SESSION_ID`. Candidate: the OpenCode plugin or the agreement sets `FACTORY_SESSION` for the agent's shell.
- With no session variable, `move in-progress` writes no `session:` line and a later `move todo` writes an empty one. Cosmetic.
- `uninstall --force` leaves the harness block in the project's `.gitignore`.
- The template ships `unslop` and `review-gates` skills; `create` installs neither and the rendered Skills list omits them, while this repository's own AGENTS.md lists `unslop`.
- `.opencode/plugins/keep-going.js` and the retired `.claude/hooks/keep-going.mjs` nearly share a name; `update` removes one of them.
- The engine keeps a `|| 6` default beside each adapter's constant. Harmless.
- The README hosts table sits after `## Install`, not inside it; a reader who stops at the end of Install misses the Codex trust step.
- The OpenCode plugin re-reads every session message on each idle to answer `tookWork`; the cost grows with session length. Not measured.
- Live-watch lines for F002 and F004 were partial in the verifier's runs: stop, block and continue were seen, but the agent declined the pushed ticket because the verifier's prompt scoped it out. The builder's own runs (`F002-codex-live-continues.txt`, `F004-opencode-live.txt`) show the agent doing the named work when the ticket is in the goal.

Proof rounds: 1
