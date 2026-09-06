---
id: C008
title: project skills: the agent writes what it learned and uses it
milestone: 
blocked-by: [C007]
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

An agent that repeats a procedure in a project, or recovers from a dead end there, writes what it learned as a skill inside that project, and every later session in that project reads it, with no approval step.

## Done when

- [x] A project skill is `.claude/skills/<name>/SKILL.md` with frontmatter `scope: project`, `learned-from: <ticket ids>`, and a one-line `menu`. It is committed with the project. `factory update` and `uninstall` leave it exactly as it is, proved by a test.
- [x] The agreement's rendered Skills region gains a second block, `Skills this project learned`, one line per project skill from its `menu`, so Claude Code, Codex and OpenCode all see it. `./factory skills sync` re-renders the region; `ticket move <id> done` runs the same render when a project skill exists that the region does not list yet.
- [x] The agreement and the harness-cli skill carry the rule: at `done`, if the ticket repeated a procedure from another ticket in this project or recovered from a dead end, write the skill before the report. A skill is a lesson, not a log: no ticket ids, dates or quoted chat in its body; `learned-from` is the only pointer back.
- [x] `./factory skills list` shows project skills apart from harness skills, with their `learned-from`.
- [x] Tests for the region block, the update and uninstall guarantee, and `skills sync`. `npm test` green, root and the app's embedded copy updated.

## Notes

The user's words on 2026-09-06: skills for each individual project, learned from experience for that specific project only, not harness level, and the agent creates and uses them by itself, no approval. Harness skills stay ours: shipped by the template, marked `harness: true`, refreshed by `update`. Today `installedSkills` lists harness skills only, so a project's own skill is invisible to the agreement; `refreshSkills` only touches catalogue names, so `update` already leaves a project skill alone. Hermes Agent's rule for the trigger is the model: a multi-step workflow worth repeating, a dead end and the working path, or a user correction. Archive of unused skills after 90 days is parked, not built.

## Commits

- 6437ff4 board: C007 rewritten to the agreed memory index design, C008 filed for project skills
- daf585d board: C008 project skills, blocked by C007
- baea914 C008: project skills - the agent writes what it learned and uses it

## Checks

- 2026-09-06 green: cd madhoob-harness && npm test - 298 pass, cd madhoobing-harness-ui && npx vitest run - 64 pass
