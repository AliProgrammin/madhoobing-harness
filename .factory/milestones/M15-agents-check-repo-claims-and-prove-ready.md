---
id: M15
title: Agents check repo claims and prove ready
requires: []
---

## Goal

Agents in the harness and its 8 projects check a project's own rule files and docs before they
trust them, say red flags before they build, and list their proof before they say "ready".

Source: Agent Setup Audit v6, 3 Nov 2026
(`~/beyon-graphify/artifacts/2026-11-01--agent-setup-audit--obj0/agent-setup-audit.html`), with
the corrections and answers in D134 and D135. No new hooks.

## Ships when

- [ ] On a fixture repo with a false rule in its AGENTS.md and two reverse proxies, `adopt` marks
      the rule FALSE and names the two proxies before it writes any ticket.
- [ ] A high-risk boundary gets a red-team report next to the blind verify report, in Claude Code
      and in Codex.
- [ ] `factory update --dry-run` on each of the 8 harness projects says "refreshed" or
      "already current" for AGENTS.md, never "kept as yours".
- [ ] Each of the 8 projects lists the `red-team-review` skill, and its own rules sit in
      `.factory/project.md`.
- [ ] The installed app ships the same harness as `madhoob-harness/`, proved by `skills-check`
      and `update-check`.
