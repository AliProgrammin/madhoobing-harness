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

- [ ] Release guardrails (guard-change release notice, 128-case plus random board guard suite, fail-closed app build-and-install script) pass end to end
- [ ] Single-process Claude Code Stop hook and trimmed ~14-skill default pack ship cleanly
- [ ] One-page Architecture block and release-readiness check are wired for new projects and high-risk or production work
- [ ] Shared command guards and compaction recovery run on OpenCode and Codex without breaking Claude Code
- [ ] CLI sources are reorganized into clean domain modules with full tests green
- [ ] Paired 4-task benchmark report is published in madhoob-harness/docs/benchmark-results.md
- [ ] Independent blind verification passes before release 
