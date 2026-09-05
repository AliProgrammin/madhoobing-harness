---
id: F029
title: Orbit as a codebase on the runner
milestone: M6
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Orbit becomes a codebase the factory can build, from its own clone on the runner. The user's
checkout at `~/Documents/Projects/orbit` is never touched. Decision: `.factory/memory.md`, 2026-09-05.

## Done when

- [ ] A clone at `/home/ubuntu/projects/orbit` with a write deploy key on the Orbit repository (github.com-orbit alias, key named factory-runner).
- [ ] Postgres 16 runs in Docker on the runner, and Orbit's `.env` for checks points at it, with the secrets the checks need generated on the runner and never printed.
- [ ] `npm run ci` is green in the clone on the runner, and its output is in the evidence.
- [ ] The harness is installed in the clone in cloud mode, the session `orbit` runs, the Harness app has an "orbit session" tab, and the bridge config lists the codebase with a one-line description.
- [ ] One AIPick ticket for Orbit reaches In Review with evidence and a pushed branch, and that branch is named in the evidence.

## Notes

## Commits

- ae9dda2 board: F027 and F029 freed, F026 code landed
