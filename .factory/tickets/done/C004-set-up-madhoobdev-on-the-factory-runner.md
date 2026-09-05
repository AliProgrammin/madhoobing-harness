---
id: C004
title: Set up madhoobdev on the factory runner
milestone: 
blocked-by: []
waiting-on:
owner: codex-madhoobdev
---

## Goal

Register AliProgrammin/madhoobdev as a codebase on the existing factory runner so the user can file its work in AIPick.

## Done when

- [x] The runner has its own madhoobdev clone, a repository-specific GitHub deploy key, cloud harness, and agent session visible in the Harness app.
- [x] The bridge lists madhoobdev and the router selects it for a portfolio task without posting a ticket or changing Orbit.
- [x] Install dependencies and run the repository's declared lint, content validation, and build. Record any pre-existing failures without changing the portfolio.
- [x] The app serves a local preview on the runner. The report gives the user a sample AIPick task and states the Factory identity blocker accurately.

## Notes

Review: checked the four acceptance criteria against runner output, the router result, clean tracked-file status, and both rendered screenshots. Setup passes. The existing source lint failures remain recorded and parked. F026 owns the separate Factory identity blocker. Sample AIPick task: "madhoobdev: fix the existing lint errors. Use AliProgrammin/madhoobdev. Keep the site's appearance and behavior unchanged. Run lint, content validation, and build. Work on a feature branch and do not deploy production."

The user authorized setup of this repository on the existing runner. Use factory-codebase and a deploy key limited to AliProgrammin/madhoobdev. Register the codebase in the existing bridge config and restart that service as required by the setup command. No production deploy, source edits, or Orbit changes. The live bridge still identifies as Admin at preflight; F026 owns the Factory token work.

## Checks

- 2026-09-05 green: runner: factory-codebase add madhoobdev (exit 0), runner: npm ci (exit 0), runner: npm run validate:content (exit 0, two articles), runner: npm run build (exit 0), runner: router test selected madhoobdev, preview: home and bench HTTP 200, Playwright opened both pages

## Commits

- bf07f8a C004: register madhoobdev on the factory runner

## Evidence

- 2026-09-05 .factory/artifacts/C004-madhoobdev-bench.png (local only)
- 2026-09-05 .factory/artifacts/C004-madhoobdev-home.png (local only)
- 2026-09-05 .factory/artifacts/C004-madhoobdev-setup.md
