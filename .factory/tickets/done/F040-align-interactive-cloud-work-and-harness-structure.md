---
id: F040
title: Align interactive cloud work and harness structure
milestone: M9
blocked-by: []
waiting-on:
owner: agent
session: 01a0868f-7c2d-7d13-8aea-19cdb9ff1acf
---

## Goal

Direct cloud work uses the local interaction flow and the current Harness implementation.

## Done when

- [x] Interactive cloud sessions ask the user directly and do not inherit unattended-only question rules.
- [x] Optional Orbit automation retains its own unattended work route without sharing the interactive checkout.
- [x] Cloud app source and installed harness files match the approved local version, with project edits preserved and differences documented.
- [x] The cloud project has a usable board, terminal, files, artifacts, and preview after the update.
- [x] The same factory folders, host adapters, and enabled harness skills exist in the local and cloud proof projects.

## Notes

The user approved this work in chat on 2026-09-09. Preserve existing project work and accounts. Record only non-secret evidence.

## Checks

- 2026-09-09 green: env without agent session variables npm test --prefix madhoob-harness - exit 0, 357/357, cloud Harness npm run typecheck, npm test, npm run build - exit 0, local signed package checks - exit 0, 14/14

## Evidence

- 2026-09-09 .factory/artifacts/F040-local-cloud-parity.md - The matching structure, modes, source, and installed-app proof
- 2026-09-09 .factory/artifacts/C019-cloud-ui-result.json - The cloud board and ticket visible through the deployed app
- 2026-09-09 .factory/artifacts/M9/F040-deploy-final.json
- 2026-09-09 .factory/artifacts/M9/F040-isolation.json
- 2026-09-09 .factory/artifacts/M9/F040-local-update-plan.json
- 2026-09-09 .factory/artifacts/M9/F040-local-update.json
- 2026-09-09 .factory/artifacts/M9/F040-source-preflight.json

## Commits

- acc3a96 F040 record local and cloud Harness parity
