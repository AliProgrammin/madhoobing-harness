---
id: B015
title: Restore browser execution in the existing Agentic-lab session
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a0774a-ffff-7d32-acf1-b08bdabc57a6
---

## Goal

Restore file, hook, and browser execution in the affected Agentic-lab runtime.

## Done when

- [x] The installed Harness app passes strict code-signature verification.
- [x] A replacement Agentic-lab session reads the project and runs its hooks.
- [x] Chromium opens and closes a probe page from that same session without the Mach-port failure.
- [x] Existing user sessions end only with user approval, and their continuation paths are preserved.

## Notes


The current Agentic-lab server holds a Claude pane, a Codex pane, and a shell pane. C009 built and verified the replacement app. The current server still fails Chromium launch. See .factory/artifacts/C009-access-review.md. No restart or install occurred.

The user approved recovery and required Harness to close before installation. Harness closed before replacement. The old app is at ~/Library/Caches/Harness-recovery/B015/Harness.app. The verified app is installed. Only Agentic-lab was stopped and restarted. Claude and Codex resumed their recorded IDs. Codex displays its untrusted Stop hook for human review. No hook trust was granted by this repair.

## Checks

- 2026-09-06 green: codesign --verify --deep --strict /Applications/Harness.app, node /tmp/B015-probe.cjs under replacement Agentic-lab herdr - 8 checks passed, Diagnostic port 9238 is closed

## Commits

- db5ab46 B015: install verified Harness and restore Agentic-lab sessions

## Evidence

- 2026-09-06 .factory/artifacts/B015-probe-result.json
- 2026-09-06 .factory/artifacts/B015-probe.cjs
- 2026-09-06 .factory/artifacts/B015-recovery.json
- 2026-09-06 .factory/artifacts/B015-verification.md
