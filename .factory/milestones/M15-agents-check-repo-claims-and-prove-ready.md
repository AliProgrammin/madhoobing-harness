---
id: M15
title: Agents check repo claims and prove ready
requires: [F059, F060, F061, F062, F063]
---

## Goal

Harness projects keep their own rules safe from updates, agents list their proof before "ready",
and the user can start an adversarial review of any project at any time, at no cost to normal speed.

Source: Agent Setup Audit v6, 3 Nov 2026
(`~/beyon-graphify/artifacts/2026-11-01--agent-setup-audit--obj0/agent-setup-audit.html`), with
the corrections and answers in D134 and D137. No new hooks.

## Ships when

- [ ] `factory update` refreshes `AGENTS.md` in each of the 8 harness projects, and each project's
      own rules sit safe in `.factory/project.md` (F059, F063).
- [ ] Agents ask before they bend a limit, keep warnings, and list their proof before "ready" (F060).
- [ ] `/red-team-review` runs only when the user starts it, in Claude Code and Codex. On a fixture
      repo with a false rule and two reverse proxies, it marks the rule FALSE and names both (F061).
- [ ] The app ships the same harness as `madhoob-harness/`, proved by `skills-check` and
      `update-check` (F062).
- [ ] A normal ticket runs no new step: nothing in M15 starts on its own except the 3 rules.

## Parked findings

- 2026-11-03: A session hook writes heartbeat files into
  `madhoob-harness/templates/basic/.factory/state/heartbeat/` when a session works inside the
  template folder. The file is untracked, but it makes the template-lock test fail, and `create`
  can copy it into a new project. Found by the F059 agent. Not fixed.
- 2026-11-04: Tests leave herdr probe servers running. 12 old ones run from temp folders
  (fx-*, uh-*/stale-probe, fresh-probe, broken-probe, pk-probe-kIFpS1). The packaged check of
  C035 also left one (stopped by hand). Found during C035. Fixed by B059 (2026-11-08): the
  checks stopped a session name the app never uses.
- 2026-11-08: `handy-check` fails "and agents are told to leave it alone". It looks for "do not
  read it" in AGENTS.md, which D107 replaced. Found during B059. Not fixed.
