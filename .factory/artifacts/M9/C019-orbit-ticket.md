---
id: C001
title: Release the approved Orbit1 title
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Release the prepared title-only Orbit1 commit to the existing production app service.

## Done when

- [x] Commit e07c353 is the only source released and changes only the visible product title files.
- [x] The checked release command uses baseline orbit-prod-app:11 and completes through the cloud Claude work profile.
- [x] The app task uses ARM64, a fixed image digest, and npm run start without migration or seed work.
- [x] The app service reaches a stable rollout with one running task.
- [x] The public login title says Orbit1, and login, health, and readiness return HTTP 200.
- [x] The worker and collaboration services keep their existing task revisions.

## Notes

Ali approved this production deployment in the active M9 session on 2026-09-09. The approved scope is the existing Orbit production app service and the prepared e07c353 title-only commit. Do not change a database, IAM, DNS, worker, or collaboration service.
