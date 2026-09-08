---
id: C016
title: Prove cloud work-account deployment and restore Orbit
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

The user can use the work Claude account on the cloud runner to deploy an Orbit2 title change, see production browser proof, and restore Orbit.

## Done when

- [x] ccw starts a separate work profile on the cloud runner, while ccp and existing personal sessions remain intact.
- [x] The user's completed work-account login works on the runner, without recording credentials.
- [x] Cloud ccw receives and completes the Orbit2 change and explicit deployment request.
- [x] The production page shows Orbit2, its health check passes, and the deployed commit and rollback target are recorded.
- [x] A browser screenshot proves Orbit2 with the production URL visible. The title is then restored to Orbit, deployed, and verified.
- [x] Independent verification checks the production outcome and session preservation.

## Notes

The user approved all scoped work without another approval step, including an EC2 upgrade if measurements justify it.
Use the existing runner i-0818afbc262c8dc99 in us-east-1 and the existing Orbit production deployment path.
The user completed login. Avoid computer use except when needed for browser proof. D092 replaces the earlier computer-use workflow and requires restoration to Orbit after the trial.
Do not change production data or account passwords. Preserve other projects and terminal sessions.
The work account is ali.almadhoob@beyon.com. Do not store its authentication code in evidence.
The latest request narrows this task to the deployment trial and restore. The performance baseline is recorded, but no EC2 resize or browser-job termination is part of this trial.
The final independent check passes. Work auth identifies Beyon, and the launcher uses the separate work profile.
Existing Harness services and old Claude processes retain their start times. The ccp alias remains unchanged.
This proves service and process continuity, not the contents of each personal session or its effective account.
No database audit or full user-workflow test was done. These evidence limits remain explicit.

## Checks

- 2026-09-08 green: Cloud ccw candidate: typecheck, focused ESLint, 1266 unit tests, Docker build and ARM64 smoke passed, Cloud aws ecs wait services-stable: exit 0 for Orbit2 and restored Orbit, Browser proof captures and SHA256 downloads: exit 0 for both titles, Cloud git diff baseline HEAD: empty after revert4ea6e907; original tree restored, node --check: both local screenshot helpers exit 0, Simple English evidence lint: exit 0 after corrections
- 2026-09-08 green: Independent final production check: pass, original image and source restored, work auth and Harness service continuity checked

## Evidence

- 2026-09-08 .factory/artifacts/C016-Orbit2-production.png - Production Orbit2 with real browser address bar (local only)
- 2026-09-08 .factory/artifacts/C016-Orbit-production.png - Restored Orbit with real browser address bar (local only)
- 2026-09-08 .factory/artifacts/C016-browser-proof.mjs
- 2026-09-08 .factory/artifacts/C016-ccw
- 2026-09-08 .factory/artifacts/C016-deployment-trial.md
- 2026-09-08 .factory/artifacts/C016-fetch-proof.mjs
- 2026-09-08 .factory/artifacts/C016-orbit-task-policy.json
- 2026-09-08 .factory/artifacts/C016-performance-baseline.md
- 2026-09-08 .factory/artifacts/verify-C016-predeploy.md
- 2026-09-08 .factory/artifacts/verify-C016-production.md
- 2026-09-08 .factory/artifacts/verify-C016-release-access.md

## Commits

- 2c949cc C016: prove cloud ccw deployment and restore Orbit with browser evidence
