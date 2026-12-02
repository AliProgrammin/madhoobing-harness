---
id: F125
title: A slop check: the agent runs the lint of the project on the files that it changed, before it says done
milestone: M24
blocked-by: []
waiting-on: Select the lint rules after the pilot: the record is .factory/artifacts/F125/lint-baseline.md - default: the lint stays installed in the harness repository only, with no rule changed
owner: agent
session:
tried: One real ticket passed through the lint: 115 findings in 15 changed files, 17 in new files
context: The lint skills are in all 10 projects. The pilot on the harness shows that the run costs 0.4 seconds, and that most findings of the anti-slop rules are style for this code base.
---

## Goal

Code that an agent writes passes a quality lint before a person reviews it. The harness uses the 2 ready skills of the lint projects as they are, and one small skill of its own that says when to use them (user, 2026-12-02).

## Done when

- [ ] The harness ships the skill `install-anti-slop` of dmmulroy/anti-slop, with no change to its text, fixed to one commit, with its MIT license, in the list of skills from other authors.
- [ ] The harness ships the skill `migrate-oxlint-config` of cloudflare/oxlint-config in the same way, with its Apache 2.0 license.
- [ ] A new harness skill `lint-practices` says: a project with its own lint tool keeps it, and the agent runs that tool; a TypeScript or JavaScript project with no lint tool gets `install-anti-slop` with a baseline, so old code is not a failure; the rule `require-readable-spacing` is off at the start; the agent runs the lint on the files that it changed before it says done; Python uses ruff and Go uses `go vet`; a language with no tool is skipped with one line; a mistake that shows up 2 times becomes a lint rule or a test.
- [ ] The skill says to prefer `migrate-oxlint-config` when the Cloudflare rule set has no beta part.
- [ ] `factory update` brings the 3 skills to a project, and `factory skills` lists them.
- [ ] Pilot: the lint is installed in the harness repository itself with a baseline, and 1 real ticket passes through it. The ticket evidence has the count of findings before and the time of one run.
- [ ] No change in the CLI commands. A warning at `factory done` comes only if the pilot shows that agents skip the lint.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Hand-off

- 2026-12-02T17:24:21.431Z: session 90321ef0-95dd-4b0d-a8c7-ed605a430e21 hit its usage limit. The ticket is free for another session.
- Note: The projects column is built, tested and committed. It is not in the installed app yet, because the package check still looks for the old dashboard. An agent repairs that now. ## The projects column - **What is built:** the dashboard screen is gone. The app opens on a project, with the projects colu
- Changed files (git status):
  -  M madhoobing-harness-ui/src/core/agents.ts
  -  M madhoobing-harness-ui/src/core/terminal.ts
  -  M madhoobing-harness-ui/test/editor-agents.test.ts
  - ?? madhoobing-harness-ui/PRODUCT.md
  - ?? madhoobing-harness-ui/scripts/_open.mjs
