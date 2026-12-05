---
id: F149
title: Share command guards and compaction recovery with OpenCode and Codex adapters
milestone: M29
blocked-by: [F146]
waiting-on:
owner: agent
touches: [madhoob-harness/templates/basic/.factory/hooks/, madhoob-harness/templates/basic/.opencode/, madhoob-harness/templates/basic/.codex/, madhoob-harness/src/05-update-init.mjs]
made: 95
---

## Goal

Extract host-neutral command guard and compaction recovery engines and wire thin OpenCode and Codex adapters while keeping Claude Code behavior unchanged.

## For whom and why

Users running OpenCode or Codex on harness projects. Today command safety guards (`cloud-guard.mjs`) and compaction board recovery (`context-recovery.mjs`) run on Claude Code only.

## How to try it

Terminal in the repository root:

1. Inspect `madhoob-harness/templates/basic/.factory/hooks/guard-engine.mjs` and `recovery-engine.mjs`.
2. Inspect `.opencode/plugins/keep-going.js` and `.codex/hooks.json` in `madhoob-harness/templates/basic/` to verify shared guard and recovery wiring.
3. Run `cd madhoob-harness && nice node --test test/*host*.test.mjs test/*guard*.test.mjs test/*recovery*.test.mjs` and confirm OpenCode, Codex, and Claude Code all enforce the same command rules and recover board state.

## Done when

- [ ] Host-neutral `guard-engine.mjs` and `recovery-engine.mjs` modules exist under `madhoob-harness/templates/basic/.factory/hooks/` and are used by Claude Code without changing Claude Code behavior (preserving D004)
- [ ] OpenCode plugin in `madhoob-harness/templates/basic/.opencode/plugins/` enforces `guard-engine.mjs` on tool execution (`tool.execute.before`) and injects board recovery on compaction/session events (`experimental.session.compacting` / `session.created`)
- [ ] Codex adapter under `madhoob-harness/templates/basic/.codex/hooks.json` wires every supported Codex hook event to the shared guard and recovery engines, and any remaining host limitation is documented in `README.md`
- [ ] Automated tests verify OpenCode, Codex, and Claude Code guard refusal and compaction recovery with exit code 0

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- abd118e Merge branch 'worktree-agent-a8d551edfab99f149'
- 1b29b16 F146 F147 F148 F149: single-process Stop hook, lean skills pack, Architecture and release-readiness checks, OpenCode and Codex parity

## Checks

- 2026-12-05 green: cd madhoob-harness && nice node --import ./test/setup.mjs --test test/host-parity.test.mjs test/factory-hooks.test.mjs test/stop-hook.test.mjs test/stop-hook-policy.test.mjs test/hooks-b079.test.mjs
