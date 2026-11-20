---
id: M23
title: Harness vNext: stability, auto Changes feed, Lean Tasks, Harness Plannotator and modular CLI
requires: []
---

Runs end to end: node madhoob-harness/scripts/release.mjs --check && npm test

## Goal

Fix the live hook, compaction, watcher, and profile bugs, cut CLI/skill/agreement overhead, add an automatic user-facing Changes feed, replace external Plannotator/Lavish with a built-in Harness Plannotator + per-project Browser, and modularize `factory.mjs`.

## Ships when

- [ ] Phase 1: `context-recovery.mjs` stays under 6 KB, `engine.mjs` ignores persistent tunnels/servers and pushes `in-progress` work, `cloud-guard.mjs` + `block-rm-var.py` have no false blocks and enforce safe heredocs, `codex.mjs` scans once, `~/.claude/` profiles are clean/synced, and the 2 red UI checks + `watch.ts` polling are fixed.
- [ ] Phase 2: `./factory done --behavior --where` writes `.factory/changes.md` + `.factory/changes.json`, `engine.mjs` enforces unreported-change summaries on Stop, the Harness App shows the Changes feed, and Lean Tasks (`start`/`done`, 3-lane default, conflict-free memory, auto-prune) ship with tests.
- [ ] Phase 3: `AGENTS.md` is <= 8 KB, shipped core skills drop from 16 to 4 (`grill`, `plan-review`, `design-mock`, `verify`), unread rules move to CLI hints/output styles, and duplicate global diagram skills are consolidated.
- [ ] Phase 4: Built-in Harness Plannotator works natively in the Harness App and standalone via `./factory review`, with Lavish cards, decision pickers, local Mermaid pan/zoom, `./factory diagram` architecture diagrams, and inline comments; Browser panel keeps per-project state.
- [ ] Phase 5: `factory.mjs` is split into `madhoob-harness/src/` modules with fast tests and build-time UI bundle generation, released and verified green.
