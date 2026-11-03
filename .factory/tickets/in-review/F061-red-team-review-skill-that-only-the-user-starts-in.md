---
id: F061
title: red-team-review skill that only the user starts, in Claude Code and Codex
milestone: M15
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

You can start an adversarial review of any harness project with `/red-team-review` in Claude Code or `$red-team-review` in Codex, and no agent starts it on its own.

## Done when

- [ ] The template ships `.claude/skills/red-team-review/` (`SKILL.md`, `reviewer-brief.md`) and `.claude/agents/red-team-reviewer.md` (read-only tools, no model named, per D109).
- [ ] `SKILL.md` sets `disable-model-invocation: true`. Codex gets the same "user only" behavior if Codex supports it; if not, the ticket names the gap.
- [ ] The brief covers the repo trust check (each repo rule TRUE / FALSE / UNKNOWN), the red-flag sweep (two parts for one job, limits, deploy paths, secrets, unwired config), claims with no proof, and ends with "Ready: NO" or "Ready: YES WITH CONDITIONS" plus what it did not check.
- [ ] `factory init` and `factory update` ship `.claude/agents/` and a `.agents/skills` link to `.claude/skills`, so Codex lists the harness skills. Proved by a CLI test.
- [ ] On a fixture repo with a false rule in its AGENTS.md and two reverse proxies, a run of the skill marks the rule FALSE and names both proxies. The report is saved under `.factory/artifacts/`.
- [ ] `npm test` passes.

## Notes

Audit S1-S4, H8-H10 folded into one user-started skill (D137). `verify`, `adopt` and `grill` do not call it.

## Checks

- 2026-11-03 green: nice npm test (575 pass, exit 0, run by the F061 CLI agent), red-team-review run on a fixture repo: rule FALSE, both proxies named, .env flagged (.factory/artifacts/red-team-F061-fixture.md)

## Commits

- cea0f00 F061 red-team-review skill that only the user starts, with read-only reviewer agent and fixture proof
- c8ab694 F059 AGENTS.md is harness-only; project rules live in .factory/project.md
- 3641f41 F061 Ship .claude/agents and link .agents/skills for Codex

## Evidence

- 2026-11-03 .factory/artifacts/red-team-F061-fixture.md
