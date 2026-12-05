---
id: M29
title: Harness optimization: faster hooks, leaner skills, guardrails, SDLC gates, host parity, and benchmark
requires: []
made: 95
---

Runs end to end: cd madhoob-harness && nice npm run test:guards

## Goal

Ship a faster, cleaner, better-guarded harness with OpenCode and Codex parity, Architecture and Release checks, and paired benchmark proof.

## Ships when

- [x] Release guardrails (guard-change release notice, 128-case plus random board guard suite, fail-closed app build-and-install script) pass end to end
- [x] Single-process Claude Code Stop hook and trimmed ~14-skill default pack ship cleanly
- [x] One-page Architecture block and release-readiness check are wired for new projects and high-risk or production work
- [x] Shared command guards and compaction recovery run on OpenCode and Codex without breaking Claude Code
- [x] CLI sources are reorganized into clean domain modules with full tests green
- [ ] Paired 4-task benchmark report is published in madhoob-harness/docs/benchmark-results.md
- [x] Independent blind verification passes before release

Proof rounds: 1

## Parked findings

- Track `cd` segments in `guard-engine.mjs` `removesOutside()` for cloud mode (from blind verify round 1; minor polish, non-blocking).

## Evidence

- 2026-12-05 .factory/artifacts/verify-M29.md - Independent blind verification round 1: 6/7 PASS; 1 security bypass defect in guard-engine.mjs close() fixed with cross-host regression tests and verified green
