---
id: F002
title: Codex runs the harness
milestone: M1
blocked-by: [F001]
waiting-on:
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

An agent running under OpenAI Codex in a harness project gets pushed back into board work when it
tries to stop, the same way Claude Code does.

## Done when

- [ ] `.factory/hooks/codex.mjs` reads the Codex Stop payload, calls the engine, and writes Codex's
      output shape: `{"decision":"block","reason":...}` for a push, `{"systemMessage":...}` for a
      say.
- [ ] The adapter never emits `hookSpecificOutput`. Codex sets `deny_unknown_fields` and rejects
      it. A test asserts the key is absent.
- [ ] `.codex/hooks.json` ships in the template and wires `Stop` to the adapter.
- [ ] Watched live, not inferred: `codex exec` in a scratch project stops, the hook blocks, and
      Codex continues and does the named work. Record what was seen in the verify report.
- [ ] `tookWork` is answered honestly on Codex, either from its `transcript_path` or from the CLI
      marker fallback. Whichever is used is written down, including its weakness.
- [ ] AGENTS.md tells an agent about hook trust, because an untrusted hook does not fire and says
      nothing.
- [ ] `npm test` green.

## Notes

**Verified on this machine, 2026-09-01**, codex-cli 0.148.0, `codex features list` reports hooks as
stable and effective. A blocking Stop hook pushed Codex back into work twice and it complied both
times, in non-interactive `codex exec`.

Codex implemented Claude Code's contract deliberately. Its embedded schema carries the comment that
Claude requires `reason` when `decision` is `block`, and that they enforce it at parse time.

Stop payload: `cwd`, `hook_event_name`, `last_assistant_message`, `model`, `permission_mode`,
`session_id`, `stop_hook_active`, `transcript_path`, `turn_id`. Note what is missing against Claude
Code: no `agent_id` and no `background_tasks`. So `isSubagent` and `backgroundBusy` need another
source on this host, or the adapter passes false and the engine's other branches carry the weight.
Decide deliberately and record it - passing false for `isSubagent` risks holding a subagent open.

Output schema: `continue`, `decision`, `reason`, `stopReason`, `suppressOutput`, `systemMessage`.

Config discovery merges layers: `~/.codex/hooks.json`, `~/.codex/config.toml` `[hooks]`,
`<repo>/.codex/hooks.json`, `<repo>/.codex/config.toml` `[hooks]`, plugin-bundled, then managed.

**Two things that fail quietly, and both belong in the agreement.**

Hook trust. Without an interactive trust, or `--dangerously-bypass-hook-trust`, the hook simply does
not fire - no warning, no error, nothing in `exec` mode. Trust is a hash of the hook definition, so
editing the script invalidates it. A harness that is not running looks exactly like one that is.

The unbounded loop, openai/codex#37937, open. A Stop hook that keeps blocking can trap Codex with
no escape. Our budget of 6 guards it already, and hook infrastructure failures must fail open.

Also worth knowing: Codex loads AGENTS.md once per session into the developer message, not per
turn - the same as Claude Code. It supports `AGENTS.override.md`, and more deeply nested files win.
It has `SessionStart` with `source: compact`, plus `PreCompact` and `PostCompact`, so context
recovery has a home here when we get to it.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- b6c949e F002: Codex runs the harness

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test

## Evidence

- 2026-09-05 .factory/artifacts/F002-codex-live-budget.txt
- 2026-09-05 .factory/artifacts/F002-codex-live-continues.txt
- 2026-09-05 .factory/artifacts/F002-codex-live-pause.txt
