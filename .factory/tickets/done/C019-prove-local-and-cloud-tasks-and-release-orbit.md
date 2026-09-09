---
id: C019
title: Prove local and cloud tasks and release Orbit
milestone: M9
blocked-by: []
waiting-on:
owner: agent
session: 01a0868f-7c2d-7d13-8aea-19cdb9ff1acf
---

## Goal

Real local and cloud tasks complete the harness loop, and the approved Orbit title release reaches production.

## Done when

- [x] An equivalent bounded agent task runs locally and in cloud, with a real ticket, implementation, green check, commit, review, and done result.
- [x] The agent task output is opened or exercised through the appropriate Harness interface.
- [x] The prepared title-only Orbit1 release uses the deployed source and preserves unrelated features and database state.
- [x] The cloud agent can use the agreed release path without the prior auto-mode refusal.
- [x] Production title, health, readiness, image, and service rollout checks pass.
- [x] Independent verification records results and any genuine external dependency.

## Notes

The user approved this work in chat on 2026-09-09. Preserve existing project work and accounts. Record only non-secret evidence.

## Checks

- 2026-09-09 green: npm test in /tmp/C019-local-proof - 4 of 4 passed, cloud proof task npm test - 7 of 7 passed, node --test factory-bridge/test/orbit-release.test.mjs - 16 of 16 passed, Orbit production login, health, and readiness - HTTP 200

## Evidence

- 2026-09-09 .factory/artifacts/C019-local-proof.md - The real local task, tests, commits, review, and Harness proof
- 2026-09-09 .factory/artifacts/C019-cloud-verification.json - The real cloud task, tests, commits, board, and live endpoint proof
- 2026-09-09 .factory/artifacts/C019-orbit-production.md - The Orbit source, image, rollout, services, and public route proof
- 2026-09-09 .factory/artifacts/C019-orbit1-production.png - The live Orbit1 title and wordmark (local only)
- 2026-09-09 .factory/artifacts/verify-M9.md - Independent verification of the full M9 result
- 2026-09-09 .factory/artifacts/C019-cloud-agent-result.json
- 2026-09-09 .factory/artifacts/C019-cloud-board.png (local only)
- 2026-09-09 .factory/artifacts/C019-cloud-ticket.png (local only)
- 2026-09-09 .factory/artifacts/C019-cloud-ui-result.json
- 2026-09-09 .factory/artifacts/C019-cloud-ui.mjs
- 2026-09-09 .factory/artifacts/C019-cloud-verify.sh
- 2026-09-09 .factory/artifacts/C019-local-agent-result.json
- 2026-09-09 .factory/artifacts/C019-local-board.png (local only)
- 2026-09-09 .factory/artifacts/C019-local-brief.txt
- 2026-09-09 .factory/artifacts/C019-local-tests.txt
- 2026-09-09 .factory/artifacts/C019-local-ticket.png (local only)
- 2026-09-09 .factory/artifacts/C019-local-ui-result.json
- 2026-09-09 .factory/artifacts/C019-local-ui.mjs
- 2026-09-09 .factory/artifacts/M9/C019-align-orbit-workspace.sh
- 2026-09-09 .factory/artifacts/M9/C019-align-progress.sh
- 2026-09-09 .factory/artifacts/M9/C019-browser-run.sh
- 2026-09-09 .factory/artifacts/M9/C019-close-orbit-ticket.sh
- 2026-09-09 .factory/artifacts/M9/C019-finalize-orbit-ticket.sh
- 2026-09-09 .factory/artifacts/M9/C019-install-orbit-ticket.sh
- 2026-09-09 .factory/artifacts/M9/C019-install-release-fix.sh
- 2026-09-09 .factory/artifacts/M9/C019-install-release-helper.sh
- 2026-09-09 .factory/artifacts/M9/C019-orbit-ticket.md
- 2026-09-09 .factory/artifacts/M9/C019-prepare-baseline.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-cache-reset.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-deps.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-deps2.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-diagnose.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-fix.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-module-check.sh
- 2026-09-09 .factory/artifacts/M9/C019-preview-restart.sh
- 2026-09-09 .factory/artifacts/M9/C019-release-diagnostics.json
- 2026-09-09 .factory/artifacts/M9/C019-release-diagnostics.sh
- 2026-09-09 .factory/artifacts/M9/C019-release-dry-run.sh
- 2026-09-09 .factory/artifacts/M9/C019-release-dry.sh
- 2026-09-09 .factory/artifacts/M9/C019-release-installed.json
- 2026-09-09 .factory/artifacts/M9/C019-release-live.json
- 2026-09-09 .factory/artifacts/M9/C019-release-progress.sh
- 2026-09-09 .factory/artifacts/M9/C019-release-proof.sh
- 2026-09-09 .factory/artifacts/M9/C019-run-release-agent.sh
- 2026-09-09 .factory/artifacts/M9/C019-runtime-proof.json
- 2026-09-09 .factory/artifacts/M9/C019-smoke-diagnose.sh
- 2026-09-09 .factory/artifacts/verify-C019-probes.mjs
- 2026-09-09 .factory/artifacts/verify-C019-release-command.md

## Commits

- 07d8fa4 C019: prove a local agent task and its Harness board
- a5bd672 C019 Add a checked Orbit app release command
- 3943d0d C019 Require a safe ECS automatic rollback baseline
- a273d28 C019 use the stable Orbit release baseline
- b4a39a6 C019 give the Orbit smoke test an isolated secret
- 547ec64 C019 record the cloud task and Orbit release proof
- 880c1f3 C019 record the independent release review
