---
id: M19
title: Speed and behavior: the 8 changes
requires: []
---

## Goal

Step 3 of the plan approved on 2026-11-12 (`.factory/plans/harness-vs-plain.html`, section "Changes with impact"): the 8 changes that take the best of the harness and of plain Claude. Each change has a mechanism, not only text, because the studies showed that text-only rules are often ignored.

## Ships when

- [ ] Batch A, one version: a working result on day one, the agent tries before it hands a step over, done means seen working, plain words and the project's own README.
- [ ] Batch B, one version: a question does not stop the work (`factory ask`), the stop hook sends a macOS notification, and the stop hook pushes only when it helps. 5 scenarios pass on a live Claude Code session and a live Codex session before it ships.
- [ ] Batch C, one version: less record keeping, tickets side by side, and a claim guard for a live session's ticket.
- [ ] `nice npm test` exits 0 for each version, made with `release.mjs`. A blind check of the milestone passes.
- [ ] The versions are rolled to orlan-claude and Agentic-lab after the user's go, with a backup first.

## Parked findings
