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

- 2026-09-05: set up on the runner. Deploy key `~/.ssh/factory-orbit` (ed25519, comment
  factory-runner) on GitHub as `factory-runner`, read-write. SSH alias `github.com-orbit` in
  `~/.ssh/config`. Clone `/home/ubuntu/projects/orbit` on main (081a466), remote
  `git@github.com-orbit:AliProgrammin/orbit.git`. Postgres 16 in Docker: container
  `factory-postgres`, volume `factory_postgres`, `127.0.0.1:5432`, user orbit, databases `orbit`
  and `orbit_test`, both migrated. `.env` and `.env.test` in the clone, secrets from
  `openssl rand -hex 32` on the runner. `.env.example` is not tracked in Orbit's git; the `.env`
  was written from the Mac copy's keys. `LOG_LEVEL=""` in `.env.example` breaks pino
  (`actions:check` fails with "default level: must be included in custom levels"), so the
  optional keys LOG_LEVEL, TRUSTED_PROXY_HOPS, SENTRY_DSN, NEXT_PUBLIC_SENTRY_DSN and
  NEXT_PUBLIC_DRAWIO_URL are left unset. Harness installed with `factory init` from
  `/home/ubuntu/projects/madhoobing-harness` (b74770d), `mode: cloud`. Orbit's tracked
  AGENTS.md, CLAUDE.md and .gitignore are restored after init; the agreement reaches Claude Code
  through `CLAUDE.local.md` (`@.factory/working-agreement.md`). `.git/info/exclude` hides
  `.factory/`, `factory`, `.claude/`, `.githooks/` and `CLAUDE.local.md`; `git status` is clean.
  Session `orbit` (Claude Code at its prompt, folder trusted) with a second window `shell`.
  Harness app tab "orbit session" (w1:tB) in the factory-todo herdr session.
- Open: the bridge config entry for the codebase (lands with the router) and the AIPick ticket
  through to In Review.

## Commits

- ae9dda2 board: F027 and F029 freed, F026 code landed
- d0bfbf3 F029: Orbit clone, Postgres and harness on the runner, npm run ci green
- fae3c57 F029: the review comment names the branch and whether it is pushed

## Evidence

- 2026-09-05 .factory/artifacts/F029-ci-on-runner.txt - npm run ci green in the runner's Orbit clone (last 60 lines)
- 2026-09-05 .factory/artifacts/F029-aipick-2-in-review.md - AIPICK-2 in review with a pushed branch on the Orbit repository

## Checks

- 2026-09-05 green: runner: cd /home/ubuntu/projects/orbit && npm run ci (exit 0, 32 unit test files), runner: npm run test:integration against orbit_test (18 files passed), runner: npx prisma migrate diff --from-url orbit --to-schema-datamodel prisma/schema.prisma --exit-code (exit 0)
- 2026-09-05 green: npm run ci (in /home/ubuntu/projects/orbit on the runner)
